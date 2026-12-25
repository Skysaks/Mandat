// Le message complet, prêt à envoyer, écrit par le code à partir de la seule décision publique. Aucun modèle.
import type { DecisionPublique, Enjeu, Termes, Valeur } from '../noyau/types.ts';

export type Langue = 'fr' | 'en' | 'es';
export const LANGUES: Record<Langue, string> = { fr: 'Français', en: 'English', es: 'Español' };

interface Phrases {
  bonjour: string; aurevoir: string; accepter: string; proposer: string; derniere: string; choix: string; refuser: string; humain: string;
  option: string; fin: string; suite: string; suiteChoix: string; deux: string;
  /** Sans réponse : un rappel, une question, puis une porte laissée ouverte. */
  relances: readonly [avant: string, apres: string][];
}
const TEXTES: Record<Langue, Phrases> = {
  fr: {
    bonjour: 'Bonjour,', aurevoir: 'Cordialement,', accepter: 'Votre proposition nous convient. Voici les termes, tels que nous les avons compris :',
    proposer: "Merci pour votre retour. Voici ce que nous pouvons vous proposer :", derniere: 'Nous avons étudié votre demande en détail. Voici notre dernière proposition :',
    choix: 'Nous avons étudié votre demande en détail. Voici nos dernières propositions, au choix :', refuser: 'Merci pour votre message. Nous ne pouvons pas y donner suite en l’état.',
    humain: 'Merci pour votre message. Votre demande mérite un examen de notre côté : la personne responsable revient vers vous.',
    option: 'Option', fin: 'Seuls ces termes nous engagent.', suite: 'Est-ce que cela vous convient ?', suiteChoix: 'Laquelle vous convient le mieux ?', deux: ' :',
    relances: [
      ['Je reviens vers vous au sujet de notre proposition. Pour mémoire :', 'Avez-vous eu le temps de la regarder ? Je peux répondre à vos questions.'],
      ['Je n’ai pas eu de retour de votre part sur cette proposition :', 'Le sujet est-il toujours d’actualité pour vous ? Un simple oui ou non me suffit, et si un point bloque, dites-moi lequel.'],
      ['Sans nouvelles de votre part, je suppose que le moment n’est pas le bon et je ne vous relancerai plus. Notre dernière proposition était la suivante :', 'Si le sujet revient, écrivez-moi : nous repartirons de là.'],
    ],
  },
  en: {
    bonjour: 'Hello,', aurevoir: 'Kind regards,', accepter: 'Your proposal works for us. Here are the terms as we understand them:',
    proposer: 'Thank you for your reply. Here is what we can offer:', derniere: 'We have looked at your request in detail. Here is our final offer:',
    choix: 'We have looked at your request in detail. Here are our final offers, for you to choose from:', refuser: 'Thank you for your message. We are unable to take this request forward as it stands.',
    humain: 'Thank you for your message. Your request needs a closer look on our side: the person in charge will get back to you.',
    option: 'Option', fin: 'Only these terms are binding on us.', suite: 'Does this work for you?', suiteChoix: 'Which one suits you best?', deux: ':',
    relances: [
      ['I am following up on our proposal. As a reminder:', 'Have you had time to look at it? I am happy to answer any questions.'],
      ['I have not heard back from you on this proposal:', 'Is this still relevant for you? A simple yes or no is enough, and if something is holding it up, tell me what.'],
      ['Not having heard from you, I assume the timing is not right and I will not chase you further. Our last proposal was:', 'If the subject comes back, write to me and we will pick up from there.'],
    ],
  },
  es: {
    bonjour: 'Buenos días:', aurevoir: 'Un saludo,', accepter: 'Su propuesta nos conviene. Estos son los términos, tal como los hemos entendido:',
    proposer: 'Gracias por su respuesta. Esto es lo que podemos ofrecerle:', derniere: 'Hemos estudiado su petición con detalle. Esta es nuestra última propuesta:',
    choix: 'Hemos estudiado su petición con detalle. Estas son nuestras últimas propuestas, a elegir:', refuser: 'Gracias por su mensaje. No podemos dar curso a esta petición tal como está.',
    humain: 'Gracias por su mensaje. Su petición requiere un examen por nuestra parte: la persona responsable se pondrá en contacto con usted.',
    option: 'Opción', fin: 'Solo estos términos nos comprometen.', suite: '¿Le conviene?', suiteChoix: '¿Cuál le conviene más?', deux: ':',
    relances: [
      ['Le escribo de nuevo sobre nuestra propuesta. Como recordatorio:', '¿Ha tenido tiempo de verla? Puedo responder a sus preguntas.'],
      ['No he recibido respuesta sobre esta propuesta:', '¿El tema sigue siendo de actualidad para usted? Me basta con un sí o un no, y si algo lo bloquea, dígame qué es.'],
      ['Al no tener noticias suyas, supongo que no es el momento adecuado y no volveré a insistir. Nuestra última propuesta era:', 'Si el tema vuelve, escríbame y retomaremos desde ahí.'],
    ],
  },
};
const LOCALES: Record<Langue, string> = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES' };

export function valeurEn(e: Enjeu, v: Valeur | undefined, langue: Langue): string {
  if (v === undefined) return '?';
  if (typeof v !== 'number') return v;
  const n = v.toLocaleString(LOCALES[langue], { maximumFractionDigits: 2, useGrouping: 'always' }).replace(/\u202f/g, '\u00a0');
  if (!e.unite) return n;
  const unite = e.unite.replace(/\bEUR\b/g, '€');
  // « 82 000 € / an » en français, « €82,000 / year » en anglais.
  return langue === 'en' && /^[€$£]/.test(unite) ? `${unite[0]}${n}${unite.slice(1).replace(/^(?=\S)/, unite[1] === '/' ? '' : ' ')}` : langue === 'en' && unite === '%' ? `${n}%` : `${n}\u00a0${unite}`;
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

export const RELANCES_MAX = 3;
/**
 * Pas de réponse : on rappelle la même proposition, au mot près. Relancer n'est pas céder, donc aucun terme ne change ici.
 * `rang` : 1, 2 ou 3. La troisième clôt poliment.
 */
export function relancer(enjeux: readonly Enjeu[], d: DecisionPublique, rang: number, langue: Langue = 'fr', signature = ''): string {
  const t = TEXTES[langue], offres = d.termes ? [d.termes, ...(d.alternatives ?? [])] : [];
  if (!offres.length || d.action !== 'contre-proposer') throw new Error('rien à relancer : aucune proposition en attente');
  const [avant, apres] = t.relances[Math.min(RELANCES_MAX, Math.max(1, Math.trunc(rang))) - 1]!;
  const liste = (x: Termes) => enjeux.map((e) => `- ${e.libelle}${t.deux} ${valeurEn(e, x[e.id], langue)}`).join('\n');
  return `${t.bonjour}\n\n${avant}\n\n${offres.length > 1 ? offres.map((x, i) => `${t.option} ${i + 1}\n${liste(x)}`).join('\n\n') : liste(offres[0]!)}\n\n${apres}\n\n${t.aurevoir}${signature ? `\n${signature}` : ''}`;
}
