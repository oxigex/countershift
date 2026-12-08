#!/usr/bin/env node
'use strict';
// Builds the Xcode project for iPhone, iPad and Mac: node tools/build-apple.js
// → ~/Desktop/Countershift-AppStore/. Sources are in apple/; the game's own files are copied in.
// Only the project (Countershift.xcodeproj and Countershift/) is rewritten; other files there stay.
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'apple');
const OUT = path.join(os.homedir(), 'Desktop', 'Countershift-AppStore');
const APP = path.join(OUT, 'Countershift'), WEB = path.join(APP, 'Web'), PROJ = path.join(OUT, 'Countershift.xcodeproj');
const BUNDLE_ID = 'com.oxigex.countershift', VERSION = '1.0', BUILD = '3';

const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };

fs.rmSync(APP, { recursive: true, force: true });

// ---------- the game ----------
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const must = (re, to) => { if (!re.test(html)) throw new Error('index.html: expected ' + re); html = html.replace(re, to); };
must(/<link rel="manifest"[^>]*>\n/, '');
must(/<link rel="apple-touch-icon"[^>]*>\n/, '');
must(/viewport-fit=cover">/, 'viewport-fit=cover,maximum-scale=1,user-scalable=no">');
must(/(<script src="platform\.js[^"]*"><\/script>)/, '$1\n<script src="native.js"></script>');
must(/(<link rel="stylesheet" href="style\.css[^"]*">)/, '$1\n<link rel="stylesheet" href="native.css">');
write(path.join(WEB, 'index.html'), html);
copy(path.join(SRC, 'native.css'), path.join(WEB, 'native.css'));
copy(path.join(SRC, 'native.js'), path.join(WEB, 'native.js'));
const files = new Set(['hintworker.js', 'icon.svg', 'vendor/three/three.module.js', 'vendor/three/three.core.js', 'vendor/three/LICENSE']);
for (const m of html.matchAll(/(?:src|href)="(?!https?:|data:|#)([^"?]+)(?:\?[^"]*)?"/g)) if (!m[1].startsWith('native.')) files.add(m[1]);
for (const f of files) copy(path.join(ROOT, f), path.join(WEB, f));

// ---------- code, privacy manifest, Mac sandbox ----------
for (const f of ['App.swift', 'WebHost.swift']) copy(path.join(SRC, f), path.join(APP, f));
const plist = body => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
${body}
</dict>
</plist>
`;
write(path.join(APP, 'PrivacyInfo.xcprivacy'), plist(`	<key>NSPrivacyTracking</key><false/>
	<key>NSPrivacyTrackingDomains</key><array/>
	<key>NSPrivacyCollectedDataTypes</key><array/>
	<key>NSPrivacyAccessedAPITypes</key>
	<array>
		<dict>
			<key>NSPrivacyAccessedAPIType</key><string>NSPrivacyAccessedAPICategoryUserDefaults</string>
			<key>NSPrivacyAccessedAPITypeReasons</key><array><string>CA92.1</string></array>
		</dict>
	</array>`));
// WKWebView needs the client entitlement in a sandboxed Mac app even though the game never goes online
write(path.join(APP, 'Countershift.entitlements'), plist(`	<key>com.apple.security.app-sandbox</key><true/>
	<key>com.apple.security.network.client</key><true/>`));

// the iPhone launch screen: the sea colour the opening animation starts on
write(path.join(APP, 'Info.plist'), plist(`	<key>UILaunchScreen</key>
	<dict><key>UIColorName</key><string>LaunchColor</string></dict>`));
write(path.join(APP, 'Assets.xcassets', 'LaunchColor.colorset', 'Contents.json'), JSON.stringify({
  colors: [{ idiom: 'universal', color: { 'color-space': 'srgb', components: { red: '0x26', green: '0x76', blue: '0x9F', alpha: '1.000' } } }],
  info: { author: 'xcode', version: 1 },
}, null, 2));

// ---------- icons ----------
const ASSETS = path.join(APP, 'Assets.xcassets'), ICONS = path.join(ASSETS, 'AppIcon.appiconset');
const info = { author: 'xcode', version: 1 };
write(path.join(ASSETS, 'Contents.json'), JSON.stringify({ info }, null, 2));
copy(path.join(SRC, 'icon-ios.png'), path.join(ICONS, 'ios-1024.png'));
const images = [{ filename: 'ios-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }];
for (const size of [16, 32, 128, 256, 512]) for (const scale of [1, 2]) {
  const name = `mac-${size}@${scale}x.png`;
  execFileSync('sips', ['-z', String(size * scale), String(size * scale), path.join(SRC, 'icon-mac.png'), '--out', path.join(ICONS, name)], { stdio: 'ignore' });
  images.push({ filename: name, idiom: 'mac', scale: `${scale}x`, size: `${size}x${size}` });
}
write(path.join(ICONS, 'Contents.json'), JSON.stringify({ images, info }, null, 2));

// ---------- the Xcode project ----------
// the signing team is picked in Xcode and lives in the project file: carry it over to the new one
const PBX = path.join(PROJ, 'project.pbxproj');
const TEAM = fs.existsSync(PBX) ? (fs.readFileSync(PBX, 'utf8').match(/DEVELOPMENT_TEAM = "?([A-Z0-9]{10})"?;/) || [])[1] : undefined;
const id = n => 'C5' + String(n).padStart(22, '0');
const sources = [['App.swift', 'sourcecode.swift', 'Sources'], ['WebHost.swift', 'sourcecode.swift', 'Sources'],
  ['Web', 'folder', 'Resources'], ['Assets.xcassets', 'folder.assetcatalog', 'Resources'], ['PrivacyInfo.xcprivacy', 'text.xml', 'Resources']];
const ref = i => id(100 + i), build = i => id(200 + i);
const phase = name => sources.map((s, i) => (s[2] === name ? `${build(i)}, ` : '')).join('');
const q = v => (/^[A-Za-z0-9_./]+$/.test(v) ? v : JSON.stringify(v));
const settings = o => Object.entries(o).map(([k, v]) => `\t\t\t\t${q(k)} = ${q(v)};`).join('\n');
const config = (n, name, o) => `\t\t${id(n)} = {isa = XCBuildConfiguration; name = ${name}; buildSettings = {\n${settings(o)}\n\t\t\t}; };`;

const project = {
  ALWAYS_SEARCH_USER_PATHS: 'NO', CLANG_ENABLE_MODULES: 'YES', CLANG_ENABLE_OBJC_ARC: 'YES', SDKROOT: 'auto',
  SUPPORTED_PLATFORMS: 'iphoneos iphonesimulator macosx', IPHONEOS_DEPLOYMENT_TARGET: '16.0', MACOSX_DEPLOYMENT_TARGET: '13.0',
  SWIFT_VERSION: '5.0', ENABLE_USER_SCRIPT_SANDBOXING: 'YES',
};
const target = {
  PRODUCT_NAME: '$(TARGET_NAME)', PRODUCT_BUNDLE_IDENTIFIER: BUNDLE_ID, MARKETING_VERSION: VERSION, CURRENT_PROJECT_VERSION: BUILD,
  CODE_SIGN_STYLE: 'Automatic', 'CODE_SIGN_ENTITLEMENTS[sdk=macosx*]': 'Countershift/Countershift.entitlements',
  'ENABLE_HARDENED_RUNTIME[sdk=macosx*]': 'YES', TARGETED_DEVICE_FAMILY: '1,2', SUPPORTS_MACCATALYST: 'NO',
  SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD: 'NO', ASSETCATALOG_COMPILER_APPICON_NAME: 'AppIcon', GENERATE_INFOPLIST_FILE: 'YES',
  INFOPLIST_KEY_CFBundleDisplayName: 'Countershift', INFOPLIST_KEY_LSApplicationCategoryType: 'public.app-category.puzzle-games',
  INFOPLIST_KEY_ITSAppUsesNonExemptEncryption: 'NO', INFOPLIST_KEY_NSHumanReadableCopyright: '',
  INFOPLIST_FILE: 'Countershift/Info.plist', INFOPLIST_KEY_UIStatusBarHidden: 'YES',
  INFOPLIST_KEY_UISupportedInterfaceOrientations_iPhone: 'UIInterfaceOrientationPortrait UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight',
  INFOPLIST_KEY_UISupportedInterfaceOrientations_iPad: 'UIInterfaceOrientationPortrait UIInterfaceOrientationPortraitUpsideDown UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight',
};

if (TEAM) target.DEVELOPMENT_TEAM = TEAM;

write(path.join(PROJ, 'project.pbxproj'), `// !$*UTF8*$!
{
	archiveVersion = 1;
	classes = {};
	objectVersion = 56;
	objects = {
${sources.map((s, i) => `\t\t${build(i)} = {isa = PBXBuildFile; fileRef = ${ref(i)}; };`).join('\n')}
${sources.map((s, i) => `\t\t${ref(i)} = {isa = PBXFileReference; lastKnownFileType = ${s[1]}; path = ${q(s[0])}; sourceTree = "<group>"; };`).join('\n')}
		${id(1)} = {isa = PBXFileReference; explicitFileType = wrapper.application; includeInIndex = 0; path = Countershift.app; sourceTree = BUILT_PRODUCTS_DIR; };
		${id(2)} = {isa = PBXFileReference; lastKnownFileType = text.plist.entitlements; path = Countershift.entitlements; sourceTree = "<group>"; };
		${id(10)} = {isa = PBXGroup; children = (${id(11)}, ${id(12)}, ); sourceTree = "<group>"; };
		${id(11)} = {isa = PBXGroup; children = (${sources.map((s, i) => ref(i) + ', ').join('')}${id(2)}, ); path = Countershift; sourceTree = "<group>"; };
		${id(12)} = {isa = PBXGroup; children = (${id(1)}, ); name = Products; sourceTree = "<group>"; };
		${id(20)} = {isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = (${phase('Sources')}); runOnlyForDeploymentPostprocessing = 0; };
		${id(21)} = {isa = PBXResourcesBuildPhase; buildActionMask = 2147483647; files = (${phase('Resources')}); runOnlyForDeploymentPostprocessing = 0; };
		${id(22)} = {isa = PBXFrameworksBuildPhase; buildActionMask = 2147483647; files = (); runOnlyForDeploymentPostprocessing = 0; };
		${id(30)} = {isa = PBXNativeTarget; buildConfigurationList = ${id(41)}; buildPhases = (${id(20)}, ${id(22)}, ${id(21)}, ); buildRules = (); dependencies = (); name = Countershift; productName = Countershift; productReference = ${id(1)}; productType = "com.apple.product-type.application"; };
		${id(31)} = {isa = PBXProject; attributes = {BuildIndependentTargetsInParallel = 1; LastSwiftUpdateCheck = 1600; LastUpgradeCheck = 1600; }; buildConfigurationList = ${id(40)}; compatibilityVersion = "Xcode 14.0"; developmentRegion = en; hasScannedForEncodings = 0; knownRegions = (en, Base, ); mainGroup = ${id(10)}; productRefGroup = ${id(12)}; projectDirPath = ""; projectRoot = ""; targets = (${id(30)}, ); };
${config(50, 'Debug', Object.assign({}, project, { ONLY_ACTIVE_ARCH: 'YES', SWIFT_OPTIMIZATION_LEVEL: '-Onone', DEBUG_INFORMATION_FORMAT: 'dwarf' }))}
${config(51, 'Release', Object.assign({}, project, { SWIFT_COMPILATION_MODE: 'wholemodule', DEBUG_INFORMATION_FORMAT: 'dwarf-with-dsym' }))}
${config(52, 'Debug', target)}
${config(53, 'Release', target)}
		${id(40)} = {isa = XCConfigurationList; buildConfigurations = (${id(50)}, ${id(51)}, ); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; };
		${id(41)} = {isa = XCConfigurationList; buildConfigurations = (${id(52)}, ${id(53)}, ); defaultConfigurationIsVisible = 0; defaultConfigurationName = Release; };
	};
	rootObject = ${id(31)};
}
`);

// ---------- the texts for the store, and a Mac build to try at once (not the one the store gets) ----------
for (const f of ['BENI-OKU.md', 'store-listing.md', 'privacy.html']) copy(path.join(SRC, f), path.join(OUT, f));
const TRY = path.join(OUT, 'Mac-deneme', 'Countershift.app', 'Contents');
fs.rmSync(path.join(OUT, 'Mac-deneme'), { recursive: true, force: true });
fs.mkdirSync(path.join(TRY, 'MacOS'), { recursive: true });
fs.mkdirSync(path.join(TRY, 'Resources'), { recursive: true });
execFileSync('swiftc', ['-parse-as-library', '-swift-version', '5', '-O', '-target', 'arm64-apple-macos13.0',
  path.join(SRC, 'App.swift'), path.join(SRC, 'WebHost.swift'), '-o', path.join(TRY, 'MacOS', 'Countershift')], { stdio: 'inherit' });
fs.cpSync(WEB, path.join(TRY, 'Resources', 'Web'), { recursive: true });
const iconset = fs.mkdtempSync(path.join(os.tmpdir(), 'icon-')) + '/AppIcon.iconset';
fs.mkdirSync(iconset);
for (const size of [16, 32, 128, 256, 512]) for (const scale of [1, 2])
  copy(path.join(ICONS, `mac-${size}@${scale}x.png`), path.join(iconset, `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`));
execFileSync('iconutil', ['-c', 'icns', iconset, '-o', path.join(TRY, 'Resources', 'AppIcon.icns')]);
write(path.join(TRY, 'Info.plist'), plist(`	<key>CFBundleExecutable</key><string>Countershift</string>
	<key>CFBundleIdentifier</key><string>${BUNDLE_ID}.try</string>
	<key>CFBundleName</key><string>Countershift</string>
	<key>CFBundlePackageType</key><string>APPL</string>
	<key>CFBundleShortVersionString</key><string>${VERSION}</string>
	<key>CFBundleVersion</key><string>${BUILD}</string>
	<key>CFBundleIconFile</key><string>AppIcon</string>
	<key>LSMinimumSystemVersion</key><string>13.0</string>
	<key>NSHighResolutionCapable</key><true/>`));
execFileSync('codesign', ['--force', '--sign', '-', path.dirname(TRY)], { stdio: 'ignore' });

for (const f of [path.join(PROJ, 'project.pbxproj'), path.join(APP, 'PrivacyInfo.xcprivacy'), path.join(APP, 'Countershift.entitlements')])
  execFileSync('plutil', ['-lint', f], { stdio: 'ignore' });
console.log('built ' + OUT);
