import type { BuiltInGamePackId } from '@zark/shared';
import type { GameRulesCopy } from './en';

export const rulesFr: Record<BuiltInGamePackId, GameRulesCopy> = {
  ludo: {
    summary: 'Faites courir vos 4 pions en bois de la maison jusqu’à votre ligne d’arrivée.',
    steps: [
      'Faites un 6 pour sortir un pion sur la case de départ.',
      'Choisissez un pion à déplacer ou glissez-le librement selon vos règles maison.',
      'Atterrir sur un pion adverse le renvoie dans sa maison.',
      'Le premier à rentrer ses 4 pions gagne !',
    ],
    controlsPhone: 'Touchez Lancer puis un pion, ou passez en vue Plateau pour glisser librement.',
    controlsTable: 'Touchez le dé et les pions directement, ou déplacez-les librement.',
    controlsTv: 'La TV affiche le plateau en plein écran tandis que les joueurs jouent sur téléphone.',
  },
  yahtzee: {
    summary: 'Lancez 5 dés et remplissez les 13 cases pour battre le record.',
    steps: [
      'Touchez Lancer et touchez un dé pour le bloquer entre deux lancers (3 standard, lancers bonus libres).',
      'Choisissez une case pour marquer (les points sont calculés à la validation).',
      'Atteindre 63 points dans la section haute donne un bonus de +35 !',
      'Une fois toutes les cases remplies, le meilleur total l’emporte.',
    ],
    controlsPhone: 'Lancez, gardez vos dés et touchez une case pour noter (2 clics pour remplacer).',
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
    summary: 'Formez des suites et groupes avec vos tuiles numérotées et videz votre chevalet.',
    steps: [
      'Un Groupe compte 3 à 4 tuiles de même chiffre et couleurs distinctes ; les carrés de 4 couleurs sont retirés automatiquement.',
      'Une Suite compte 3 à 13 chiffres consécutifs de même couleur (les Jokers comblent les trous) et se trie automatiquement.',
      'Piochez dans le Sac (sans passer votre tour) ou dans la Défausse, touchez directement une combinaison pour ajouter vos tuiles et défaussez une tuile si vous voulez.',
      'Vous hésitez ? Touchez Annuler pour restaurer le sac, la défausse, les séries et les carrés retirés.',
    ],
    controlsPhone: 'Faites défiler le carrousel des séries et touchez pour ajouter, passez en 2 rangées, triez, piochez, défaussez ou annulez.',
    controlsTable: 'Affiche les combinaisons triées, le sac, la défausse et les carrés retirés comme sur une vraie table.',
    controlsTv: 'La TV affiche séries, défausse et carrés tandis que les chevalets restent secrets.',
  },
  skyjo: {
    summary: 'Retournez, piochez et échangez des cartes dans votre grille 4×3 (150 cartes, valeurs −2 à 12) pour viser le score le plus bas.',
    steps: [
      'Chacun commence avec 12 cartes face cachée. Retournez-en 2 : la plus forte somme commence.',
      'À votre tour, prenez la défausse (échange) ou piochez (échange, ou défausse + retourner 1 carte cachée).',
      'Trois cartes identiques visibles dans une même colonne sont immédiatement défaussées !',
      'Dès qu’un joueur révèle sa dernière carte, les autres jouent 1 dernier tour. Si le finisseur n’a pas strictement le plus petit score positif, ses points sont doublés (×2).',
      'La partie s’arrête à 100 points : le plus petit total l’emporte !',
    ],
    controlsPhone: 'Retournez 2 cartes au départ, touchez Pioche ou Défausse puis une case de votre grille 4×3.',
    controlsTable: 'Affiche pioche, défausse et toutes les grilles 4×3 en direct.',
    controlsTv: 'La TV affiche les grilles et totaux ; les cartes cachées et piochées restent strictement secrètes.',
  },
  'ticket-to-ride': {
    summary: 'Table de cartes Les Aventuriers du Rail (110 cartes, 8 couleurs + 14 jokers) avec 5 cartes visibles, remélange libre et piste 0–99.',
    steps: [
      'Chaque joueur démarre avec 4 cartes et choisit l’une des 5 couleurs : Bleu, Jaune, Rouge, Vert ou Noir.',
      'À votre tour, piochez 2 cartes dans la pioche, parmi les 5 visibles ou un mélange (remplacement immédiat).',
      'Défaussez vos cartes face visible — librement ou avec un score de route (1–7 wagons : 1→1, 2→2, 3→4, 4→7, 5→10, 6→15, 7→18 pts).',
      'À tout moment, « Remélanger la défausse » remet toutes les cartes défaussées face cachée dans la pioche.',
      'Les scores avancent en direct autour de la piste 0–99 (badge +100 au-delà de 100) ; utilisez ± pour les destinations.',
    ],
    controlsPhone: 'Choisissez votre couleur, piochez ou prenez parmi les 5 visibles, défaussez/marquez des routes et remélangez la défausse librement.',
    controlsTable: 'Affiche la pioche, les 5 visibles, la défausse, les nombres de cartes et la piste périphérique 0–99.',
    controlsTv: 'La TV affiche la piste 0–99, la pioche, les 5 visibles, la défausse et les compteurs sans montrer les mains privées.',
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
    summary: 'Associez vos 2 cartes privées (sans piocher) aux 5 cartes communes pour remporter le pot.',
    steps: [
      'Chaque joueur reçoit exactement 2 cartes cachées et 1 000 jetons ; piocher est désactivé.',
      'Préparez vos jetons, retirez-en avant de valider et posez la mise sur la table.',
      'Les mises et le montant à suivre s’affichent en direct sur chaque téléphone et autour de la table.',
      'Révélez Flop (3), Turn (1) et River (1), puis posez vos cartes face visible ou cachée au centre pour l’abattage.',
    ],
    controlsPhone: 'Préparez ou retirez des jetons avant de miser, posez vos cartes face visible/cachée et révélez-les en un geste.',
    controlsTable: 'Flop/Turn/River, pot, mise max, montant à suivre et cartes nominatives.',
    controlsTv: 'Tapis épuré avec cartes communes, mises en direct, pot et abattage.',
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
    summary: 'Canasta table libre (108 cartes : 2×52 + 4 Jokers) avec main privée, étalages ouverts et équipes libres.',
    steps: [
      'Distribution automatique : 15 cartes à 2 joueurs, 13 à 3, 11 à 4+, plus 1 carte de départ.',
      'Choisissez librement vos équipes (Solo ou Équipe A–D) dans le score pour voir le total combiné.',
      'Posez librement dans la zone ouverte ou ramassez toute la défausse en 1 geste, comme sur une vraie table.',
    ],
    controlsPhone: 'Sélectionnez des cartes pour les poser dans la zone ouverte ou touchez Tas pour prendre toute la défausse.',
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
