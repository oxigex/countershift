/* COUNTERSHIFT — texts, part 6: the help cards of the silt channel and of the lock chamber with its pumps.
 * Languages without a line here show the English one (game.js: t() falls back to English). */
window.CSI18N.keys.push('tip_silt', 'tip_lock');
Object.entries({
  en: ['Silted channel: the sandbank closes for good behind the last boat that leaves it. Plan the way in and the way out.',
    'Lock chamber: a boat on a pump turns the chamber, and it rises or falls with its boats. Boats only cross into water of the same height.'],
  tr: ['Siltli kanal: üstünden son tekne ayrılınca kum bankı bir daha açılmamak üzere kapanır. Gidiş yolunu da dönüş yolunu da planla.',
    'Kilit odası: pompaya basan tekne odayı çevirir, oda tekneleriyle birlikte yükselir ya da alçalır. Tekneler yalnız aynı yükseklikteki suya geçebilir.'],
  de: ['Verlandeter Kanal: Hinter dem letzten Boot, das ihn verlässt, schließt sich die Sandbank für immer. Plane Hin- und Rückweg.',
    'Schleusenkammer: Ein Boot auf einer Pumpe lässt die Kammer steigen oder sinken, samt ihren Booten. Boote wechseln nur zwischen gleich hohem Wasser.'],
  es: ['Canal cegado: el banco de arena se cierra para siempre tras el último barco que sale. Planea la ida y la vuelta.',
    'Cámara de esclusa: un barco sobre una bomba hace subir o bajar la cámara con sus barcos. Los barcos solo pasan entre aguas de la misma altura.'],
  fr: ['Chenal ensablé : le banc de sable se referme pour de bon derrière le dernier bateau qui le quitte. Prévois l’aller et le retour.',
    'Sas d’écluse : un bateau sur une pompe fait monter ou descendre le sas avec ses bateaux. Les bateaux ne passent qu’entre eaux de même hauteur.'],
}).forEach(([code, v]) => { if (window.CSI18N.s[code]) window.CSI18N.s[code].push(...v); });
