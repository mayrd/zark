import type { BuiltInGamePackId } from '@zark/shared';
import type { GameRulesCopy } from './en';

export const rulesFr: Record<BuiltInGamePackId, GameRulesCopy> = {
  ludo: {
    summary: 'Faites courir vos 4 pions en bois de la maison jusqu’à votre ligne d’arrivée.',
    steps: [
      'Faites un 6 pour sortir un pion sur la case de départ.',
      'Touchez un pion lumineux pour avancer automatiquement (un 6 offre un lancer bonus).',
      'Atterrir sur un pion adverse le renvoie dans sa maison.',
      'Le premier à rentrer ses 4 pions gagne !',
    ],
    controlsPhone: 'Touchez Lancer puis un pion lumineux, ou passez en vue Plateau pour glisser librement.',
    controlsTable: 'Touchez le dé et les pions directement, ou déplacez-les selon vos règles maison.',
    controlsTv: 'La TV affiche le plateau en plein écran tandis que les joueurs jouent sur téléphone.',
  },
  yahtzee: {
    summary: 'Lancez 5 dés jusqu’à 3 fois par tour et remplissez les 13 cases pour battre le record.',
    steps: [
      'Touchez Lancer (jusqu’à 3 lancers). Touchez un dé pour le bloquer entre deux lancers.',
      'Choisissez une case libre pour marquer (même pour 0 point).',
      'Atteindre 63 points dans la section haute donne un bonus de +35 !',
      'Une fois toutes les cases remplies, le meilleur total l’emporte.',
    ],
    controlsPhone: 'Lancez, gardez vos dés et choisissez une case avec aperçu (2 clics pour barrer à 0).',
    controlsTable: 'Gros dés et feuille de score complète sur la même tablette.',
    controlsTv: 'La TV affiche les grands dés et les scores en direct.',
  },
  'word-agents': {
    summary: 'Deux équipes cherchent leurs mots secrets avant l’adversaire — sans toucher l’Assassin !',
    steps: [
      'Un joueur par équipe est Maître-Espion (il voit la grille colorée secrète sur son téléphone).',
      'Le Maître actif donne un indice d’un mot et un chiffre (ex. OCÉAN · 2).',
      'Les Agents touchent les mots correspondants (jusqu’à chiffre + 1 essais).',
      'L’Assassin met fin à la partie immédiatement. Un mot neutre ou adverse passe le tour.',
    ],
    controlsPhone: 'Choisissez équipe et rôle. Les Maîtres utilisent l’écran de confidentialité; les Agents valident en 2 clics.',
    controlsTable: 'Grille 5×5 publique avec confirmation en 2 clics; les rôles cachés restent secrets.',
    controlsTv: 'La TV affiche la grande grille 5×5 et l’indice sans jamais montrer les rôles secrets.',
  },
  'tile-rummy': {
    summary: 'Formez des suites et groupes valides avec vos tuiles numérotées et videz votre chevalet.',
    steps: [
      'Un Groupe valide compte 3 à 4 tuiles de même chiffre et couleurs distinctes.',
      'Une Suite valide compte 3 à 13 chiffres consécutifs de même couleur (les Jokers remplacent).',
      'Sélectionnez vos tuiles pour Poser, Ajouter sur une combinaison ou Piocher.',
      'Vous hésitez ? Touchez Annuler le tour pour tout rétablir proprement.',
    ],
    controlsPhone: 'Faites défiler le chevalet ou passez en 2 rangées, triez par Couleur/Chiffre, posez ou piochez.',
    controlsTable: 'Affiche les combinaisons avec pastilles vert/ambre et le nombre de tuiles restantes.',
    controlsTv: 'La TV affiche toutes les combinaisons tandis que les chevalets restent secrets.',
  },
  'color-match': {
    summary: 'Videz votre main en premier en jouant une carte de même couleur, chiffre ou symbole.',
    steps: [
      'Départ avec 7 cartes chacun et 1 carte retournée sur la défausse.',
      'Jouez une carte assortie ou piochez.',
      'Utilisez Passer, Inversion, +2, Joker et +4 selon vos règles familiales.',
    ],
    controlsPhone: 'Glissez vers le haut pour jouer. Utilisez TV et Table pour Inversion ou tour suivant.',
    controlsTable: 'Glissez librement les cartes et suivez les manches au tableau des scores.',
    controlsTv: 'Affiche la pioche, la défausse et le tour actif sans exposer les mains.',
  },
  'texas-holdem': {
    summary: 'Associez vos 2 cartes privées aux 5 cartes communes pour remporter le pot.',
    steps: [
      'Chaque joueur reçoit 2 cartes cachées et 1 000 jetons.',
      'Misez des jetons depuis votre téléphone vers le pot central.',
      'Révélez Flop (3), Turn (1), River (1), puis attribuez le pot au gagnant.',
    ],
    controlsPhone: 'Consultez vos cartes avec le bouclier, misez et gérez les phases depuis Table.',
    controlsTable: 'Emplacements Flop/Turn/River, pot en direct et actions du croupier.',
    controlsTv: 'Tapis épuré avec les cartes communes et le pot géant.',
  },
  'mau-mau': {
    summary: 'Jeu rapide de 32 cartes : suivez la couleur ou la valeur pour finir premier.',
    steps: [
      'Chaque joueur reçoit 5 cartes et une carte de départ est retournée.',
      'Posez une carte compatible ou piochez.',
      'Jouez 7 (+2), 8 (passer) et Valet (choix couleur) selon vos règles maison.',
    ],
    controlsPhone: 'Glissez vers le haut pour jouer, vers le bas pour piocher, double-tapez pour retourner.',
    controlsTable: 'Déplacez librement les cartes ou inversez le sens de jeu.',
    controlsTv: 'Vue épurée avec la carte de défausse et le joueur actif.',
  },
  rummy: {
    summary: 'Composez des brelans et suites avec 110 cartes (2×52 + 6 Jokers).',
    steps: [
      'Piochez ou prenez la carte du dessus de la défausse.',
      'Posez vos combinaisons dans la grande zone dédiée.',
      'Défaussez une carte pour terminer votre tour.',
    ],
    controlsPhone: 'Triez vos 13 cartes, sélectionnez-en plusieurs pour poser ou passez en 2 rangées.',
    controlsTable: 'Grand espace ouvert pour organiser toutes les combinaisons.',
    controlsTv: 'Vue claire des combinaisons posées tout en gardant les mains privées.',
  },
  canasta: {
    summary: 'Canasta table libre (108 cartes : 2×52 + 4 Jokers) avec main privée, étalages ouverts, équipes libres et aides non bloquantes.',
    steps: [
      'Distribution automatique : 15 cartes à 2 joueurs, 13 à 3, 11 à 4+, plus 1 carte de départ.',
      'Choisissez librement vos équipes (Solo ou Équipe A–D) dans le score pour voir le total combiné.',
      'Posez librement dans la zone ouverte ou ramassez toute la défausse en 1 geste — les indices ne bloquent jamais.',
    ],
    controlsPhone: 'Sélectionnez des cartes pour voir les points Canasta (50/90/120) et touchez Tas pour prendre toute la défausse.',
    controlsTable: 'Zone d’étalage spacieuse pour organiser librement les combinaisons face visible.',
    controlsTv: 'Affiche badges d’équipe, nombre de cartes, défausse et combinaisons ouvertes depuis le canapé.',
  },
  skat: {
    summary: 'Classique allemand de plis à 32 cartes : 10 en main et 2 cachées au Skat.',
    steps: [
      'Chaque joueur reçoit 10 cartes; 2 restent cachées au Skat.',
      'Jouez une carte par tour dans le pli central.',
      'Touchez Ramasser le pli pour attribuer les cartes au gagnant.',
    ],
    controlsPhone: 'Protégez vos cartes, glissez pour jouer et notez les points.',
    controlsTable: 'Affiche le Skat, le pli central et le choix rapide du gagnant.',
    controlsTv: 'Bonne lisibilité des cartes posées dans le pli en cours.',
  },
  doppelkopf: {
    summary: 'Jeu de plis pour 4 joueurs avec double paquet de 40 cartes (10–As).',
    steps: [
      'Les 4 joueurs assis reçoivent chacun 10 cartes.',
      'Posez une carte au centre à chaque pli.',
      'Ramassez le pli et notez les scores par manche.',
    ],
    controlsPhone: 'Jouez depuis votre main et ramassez les plis via TV et Table.',
    controlsTable: 'Zone de pli centrale avec ramassage rapide et tableau des scores.',
    controlsTv: 'Affichage géant des cartes du pli actuel.',
  },
  wizard: {
    summary: 'Prédisez exactement votre nombre de plis avec 4 Magiciens, 4 Bouffons et un atout.',
    steps: [
      'Manche 1 : 1 carte, manche 2 : 2 cartes, etc.',
      'Réglez votre pari avant de jouer dans la barre de main ou les scores.',
      'Pari exact : +20 + 10/pli · Écart : -10 par pli manqué.',
    ],
    controlsPhone: 'Réglez votre pari sur la barre de main et jouez vos cartes.',
    controlsTable: 'Affiche l’atout, le pli et le calcul automatique des manches.',
    controlsTv: 'Affichez le tableau des scores géant à distance depuis un téléphone.',
  },
  sandbox: {
    summary: 'Table libre 52/32 cartes avec glisser libre, dés et tableau des scores.',
    steps: [
      'Créez un paquet de 52 ou 32 cartes depuis l’onglet Table.',
      'Distribuez, retournez ou déplacez librement.',
      'Utilisez les dés et les scores pour tous vos jeux maison.',
    ],
    controlsPhone: 'Jouez face visible ou cachée, annulez vos coups et pilotez la TV.',
    controlsTable: 'Contrôle complet : glisser, distribuer, mélanger et lancer les dés.',
    controlsTv: 'Grande table propre pilotée depuis les téléphones.',
  },
};
