// Après les styles, avant le premier affichage : les réglages de la personne, puis la largeur réellement disponible.
// Une requête @media ignore la taille du texte : à texte agrandi, un écran de 1280 px n'en vaut plus que 930, et la page doit
// passer sur une colonne. Chaque seuil devient donc une classe sur <html>, calculée en tenant compte du texte.
(() => {
  const racine = document.documentElement, SEUILS = [340, 480, 520, 620, 720, 760, 820, 860, 940, 979, 1180];
  let r = {};
  try { r = JSON.parse(localStorage.getItem('affichage/1') || '{}') || {}; } catch { /* stockage refusé : réglages d'origine */ }
  for (const k of ['taille', 'espace', 'contraste', 'theme', 'calme']) if (typeof r[k] === 'string' && r[k]) racine.dataset[k] = r[k];
  const contraste = matchMedia('(prefers-contrast: more)');
  const mesurer = () => {
    racine.classList.toggle('contraste', racine.dataset.contraste === 'renforce' || contraste.matches);
    const largeur = innerWidth / (parseFloat(getComputedStyle(racine).fontSize) / 16);
    for (const s of SEUILS) racine.classList.toggle(`e${s}`, largeur <= s);
  };
  mesurer();
  addEventListener('resize', mesurer);
  addEventListener('affichage', mesurer);
  contraste.addEventListener('change', mesurer);
})();
