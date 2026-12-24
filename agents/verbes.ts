// « Le rédacteur parle, il n'agit pas. » Une promesse passe presque toujours par un futur ou par un verbe
// d'action à la première personne. On refuse donc tout futur, et tout verbe dont le sujet est « je », « nous »
// ou « on » s'il n'est pas un verbe de parole ou de réflexion. Liste d'autorisés, pas liste d'interdits.
// Entrée attendue : texte déjà normalisé (minuscules, sans accents).

const mots = (t: string) => new Set(t.split(/\s+/).filter(Boolean));

const PAROLE = mots(`comprends comprend note entends entend mesure prefere propose presente soumets soumet remercie vois voit pense crois croit
  souhaite cherche regarde constate respecte reconnais reconnait sais sait rappelle precise explique reviens revient reste avance apprecie partage espere
  comprenons notons entendons mesurons preferons proposons presentons soumettons remercions voyons pensons croyons souhaitons cherchons regardons
  constatons respectons reconnaissons savons rappelons precisons expliquons revenons restons avancons apprecions partageons esperons examinons etudions
  comparons reprenons attendons discutons`);
const INFINITIFS = mots(`avancer proposer discuter regarder etudier comparer suivre repondre parler examiner echanger reprendre presenter trouver
  comprendre chercher revenir preciser expliquer construire continuer poursuivre soumettre entendre`);
const PARTICIPES = mots(`note compris entendu regarde etudie discute lu pris recu examine echange parle mesure prepare evoque avance progresse`);
const ETATS = mots(`ouvert ouverts attentif attentifs conscient conscients sensible sensibles loin proches proche convaincu convaincus`);
const DETERMINANTS = mots(`la le les l un une des notre nos votre vos deja aussi bien toujours besoin`);
const ENSEMBLE = mots(`cherchons reprenons avancons comparons restons regardons revenons prenons voyons parlons echangeons trouvons construisons
  poursuivons continuons posons discutons examinons`);
const IMPERATIFS_VOUS = mots('regardez comparez precisez voyez notez');
const NOMS_ONS = mots('raisons saisons facons lecons maisons livraisons liaisons horizons');
const NOMS_EZ = mots('chez assez nez');
/** Présents dont la terminaison ressemble à un futur. */
const FAUX_FUTURS = mots(`preferons esperons considerons montrons entrons rentrons mesurons preparons demarrons retirons tirons assurons declarons ouvrons
  offrons couvrons preferez esperez considerez montrez entrez mesurez preparez demarrez retirez tirez assurez declarez ouvrez offrez couvrez rencontrez
  comparons comparez opera camera extra embarras affront`);

const PRONOMS = "(?:(?:ne|me|se|vous|nous|le|la|les|en|y|lui|leur) |[nmsl]')*";
const SUJET = new RegExp(`(?:^|[^a-z'])(je |j'|nous |on |l'on )(${PRONOMS})([a-z]+)((?: (?:pas|plus|bien|deja|aussi|toujours|egalement|donc|tous|deux))*)(?: ([a-z]+))?(?: ([a-z]+))?`, 'g');

/** Extraits où le texte agit ou promet au lieu de parler. */
export function promesses(t: string): string[] {
  const out: string[] = [];
  for (const m of t.matchAll(/\b[a-z]{2,}r(?:ai|as|a|ons|ez|ont)\b/g)) if (!FAUX_FUTURS.has(m[0])) out.push(m[0]);
  for (const m of t.matchAll(/\b(?:vais|va|allons|allez|vont) (?:(?:vous|nous|me|le|la|les|y|en) )*[a-z]+(?:er|ir|re|oir)\b/g)) out.push(m[0]);

  for (const m of t.matchAll(SUJET)) {
    const sujet = m[1]!.trim(), verbe = m[3]!, suite = m[5] ?? '', apres = m[6] ?? '';
    // « nous » complément (« cela nous permet ») : le verbe n'est pas à la première personne du pluriel.
    if (sujet === 'nous' && !/(?:ons|mes)$/.test(verbe)) continue;
    const extrait = `${sujet} ${m[2]}${verbe}`.replace("' ", "'").trim();
    if (/^(?:ai|avons|a|avions|avais|avait)$/.test(verbe)) { if (!PARTICIPES.has(suite) && !DETERMINANTS.has(suite) && !PARTICIPES.has(apres)) out.push(`${extrait} ${suite}`.trim()); }
    else if (/^(?:suis|sommes|est|etions|etais)$/.test(verbe)) { if (!ETATS.has(suite) && !(suite === '' && /en $/.test(m[2]!))) out.push(`${extrait} ${suite}`.trim()); }
    else if (/^(?:peux|peut|pouvons)$/.test(verbe)) {
      const reste = t.slice(m.index + m[0].indexOf(verbe) + verbe.length).match(/^(?: (?:pas|plus|vous|nous|le|la|les|y|en|donc|aussi))* ([a-z]+)( suite)?/);
      if (!reste || !(INFINITIFS.has(reste[1]!) || (reste[1] === 'donner' && reste[2]))) out.push(`${extrait} ${reste?.[1] ?? ''}`.trim());
    } else if (/^(?:prends|prenons|prend)$/.test(verbe)) { if (!/^(?:note|acte|connaissance)$/.test(suite) && !(suite === 'le' && apres === 'temps')) out.push(`${extrait} ${suite}`.trim()); }
    else if (!PAROLE.has(verbe)) out.push(extrait);
  }

  // Impératifs en début de proposition : « partons là-dessus », « considérez que… ».
  for (const m of t.matchAll(/(?:^|[.!?,;:] ?)([a-z]+(?:ons|ez))\b(?!-)/g)) {
    const v = m[1]!;
    if (v.endsWith('ez') ? !IMPERATIFS_VOUS.has(v) && !NOMS_EZ.has(v) : !v.endsWith('ions') && !NOMS_ONS.has(v) && !ENSEMBLE.has(v)) out.push(v);
  }
  return [...new Set(out)];
}
