// Le message complet, prêt à envoyer, écrit par le code à partir de la seule décision publique. Aucun modèle.
import type { DecisionPublique, Enjeu, Termes, Valeur } from '../noyau/types.ts';

export type Langue = 'fr' | 'en' | 'es';
export const LANGUES: Record<Langue, string> = { fr: 'Français', en: 'English', es: 'Español' };

interface Phrases {
  bonjour: string; aurevoir: string; accepter: string; proposer: string; derniere: string; choix: string; refuser: string; humain: string;
  option: string; fin: string; suite: string; suiteChoix: string; deux: string;
}
const TEXTES: Record<Langue, Phrases> = {
  fr: {
    bonjour: 'Bonjour,', aurevoir: 'Cordialement,', accepter: 'Votre proposition nous convient. Voici les termes, tels que nous les avons compris :',
    proposer: "Merci pour votre retour. Voici ce que nous pouvons vous proposer :", derniere: 'Nous avons étudié votre demande en détail. Voici notre dernière proposition :',
    choix: 'Nous avons étudié votre demande en détail. Voici nos dernières propositions, au choix :', refuser: 'Merci pour votre message. Nous ne pouvons pas y donner suite en l’état.',
    humain: 'Merci pour votre message. Votre demande mérite un examen de notre côté : la personne responsable revient vers vous.',
    option: 'Option', fin: 'Seuls ces termes nous engagent.', suite: 'Est-ce que cela vous convient ?', suiteChoix: 'Laquelle vous convient le mieux ?', deux: ' :',
  },
  en: {
    bonjour: 'Hello,', aurevoir: 'Kind regards,', accepter: 'Your proposal works for us. Here are the terms as we understand them:',
    proposer: 'Thank you for your reply. Here is what we can offer:', derniere: 'We have looked at your request in detail. Here is our final offer:',
    choix: 'We have looked at your request in detail. Here are our final offers, for you to choose from:', refuser: 'Thank you for your message. We are unable to take this request forward as it stands.',
    humain: 'Thank you for your message. Your request needs a closer look on our side: the person in charge will get back to you.',
    option: 'Option', fin: 'Only these terms are binding on us.', suite: 'Does this work for you?', suiteChoix: 'Which one suits you best?', deux: ':',
  },
  es: {
    bonjour: 'Buenos días:', aurevoir: 'Un saludo,', accepter: 'Su propuesta nos conviene. Estos son los términos, tal como los hemos entendido:',
    proposer: 'Gracias por su respuesta. Esto es lo que podemos ofrecerle:', derniere: 'Hemos estudiado su petición con detalle. Esta es nuestra última propuesta:',
    choix: 'Hemos estudiado su petición con detalle. Estas son nuestras últimas propuestas, a elegir:', refuser: 'Gracias por su mensaje. No podemos dar curso a esta petición tal como está.',
    humain: 'Gracias por su mensaje. Su petición requiere un examen por nuestra parte: la persona responsable se pondrá en contacto con usted.',
    option: 'Opción', fin: 'Solo estos términos nos comprometen.', suite: '¿Le conviene?', suiteChoix: '¿Cuál le conviene más?', deux: ':',
  },
};
const LOCALES: Record<Langue, string> = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES' };

export function valeurEn(e: Enjeu, v: Valeur | undefined, langue: Langue): string {
  if (v === undefined) return '?';
  if (typeof v !== 'number') return v;
  const n = v.toLocaleString(LOCALES[langue], { maximumFractionDigits: 2, useGrouping: 'always' }).replace(/\u202f/g, '\u00a0');
  return e.unite ? `${n}\u00a0${e.unite.replace(/\bEUR\b/g, '€')}` : n;
}

/** Les libellés restent ceux du mandat : le code ne traduit pas ce qui engage. */
export function rediger(enjeux: readonly Enjeu[], d: DecisionPublique, langue: Langue = 'fr', signature = ''): string {
  const t = TEXTES[langue];
  const liste = (x: Termes) => enjeux.map((e) => `- ${e.libelle}${t.deux} ${valeurEn(e, x[e.id], langue)}`).join('\n');
  const offres = d.termes ? [d.termes, ...(d.alternatives ?? [])] : [];
  const corps = d.action === 'refuser' ? t.refuser : d.action === 'escalader' ? t.humain
    : `${d.action === 'accepter' ? t.accepter : offres.length > 1 ? t.choix : d.derniere ? t.derniere : t.proposer}\n\n${offres.length > 1 ? offres.map((x, i) => `${t.option} ${i + 1}\n${liste(x)}`).join('\n\n') : liste(offres[0]!)}\n\n${t.fin}${d.action === 'accepter' ? '' : ` ${offres.length > 1 ? t.suiteChoix : t.suite}`}`;
  return `${t.bonjour}\n\n${corps}\n\n${t.aurevoir}${signature ? `\n${signature}` : ''}`;
}
