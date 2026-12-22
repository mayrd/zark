import type { BuiltInGamePackId } from '@zark/shared';
import type { GameRulesCopy } from './en';

export const rulesDe: Record<BuiltInGamePackId, GameRulesCopy> = {
  ludo: {
    summary: 'Bringe alle 4 Holzfiguren aus deinem Haus einmal rund um das Kreuz ins Ziel.',
    steps: [
      'Würfle eine 6, um eine Figur aus dem Haus auf dein Startfeld zu setzen.',
      'Wähle eine Figur zum Ziehen oder verschiebe sie frei nach euren Hausregeln.',
      'Landest du auf einer gegnerischen Figur, wird sie ins Haus zurückgeschickt.',
      'Wer zuerst alle 4 Figuren im eigenen Zielfeld hat, gewinnt!',
    ],
    controlsPhone: 'Tippe auf Würfeln und dann auf eine Figur oder wechsele ins Brett zum freien Verschieben.',
    controlsTable: 'Tippe direkt auf Würfel und Figuren oder ziehe sie frei nach Hausregeln.',
    controlsTv: 'Der Fernseher zeigt das große Brett übersichtlich, während alle am Handy würfeln.',
  },
  yahtzee: {
    summary: 'Würfle mit 5 Würfeln und fülle alle 13 Felder für die höchste Gesamtpunktzahl.',
    steps: [
      'Tippe auf Würfeln und tippe Würfel zum Halten an (3 Würfe Standard, Zusatzwürfe jederzeit möglich).',
      'Wähle ein freies Feld zum Eintragen (Punkte werden erst beim Eintragen berechnet).',
      'Ab 63 Punkten im oberen Bereich gibt es +35 Bonus-Punkte!',
      'Sind alle Felder voll, gewinnt die höchste Gesamtsumme.',
    ],
    controlsPhone: 'Würfeln, Würfel halten und ein Feld antippen zum Eintragen (2× tippen zum Überschreiben).',
    controlsTable: 'Große Würfel und gemeinsamer Kniffel-Block direkt zum Tippen am Tisch.',
    controlsTv: 'Der TV zeigt große Würfel und alle Punktetabellen live für den ganzen Raum.',
  },
  'tile-rummy': {
    summary: 'Lege farbige Zahlensteine in Reihen & Gruppen aus und leere zuerst dein Bänkchen.',
    steps: [
      'Eine Gruppe besteht aus 3–4 gleichen Zahlen in verschiedenen Farben; komplette 4er-Gruppen räumen sich automatisch vom Tisch.',
      'Eine Reihe besteht aus 3–13 aufeinanderfolgenden Zahlen derselben Farbe (Joker füllen Lücken) und wird automatisch aufsteigend sortiert.',
      'Ziehe aus dem Beutel (ohne Zugverlust!) oder von der Ablage, tippe bei ausgewählten Steinen direkt auf eine Auslage zum Anlegen und lege auf Wunsch zum Schluss einen Stein ab.',
      'Umentschieden? Mit „Zurück“ werden Beutel, Ablage, Auslagen und abgeräumte 4er-Sets sauber wiederhergestellt.',
    ],
    controlsPhone: 'Scrolle durch die Auslagen-Karten und tippe direkt zum Anlegen, schalte 2 Reihen um, sortiere nach Farbe/Zahl, ziehe, lege ab oder mache rückgängig.',
    controlsTable: 'Zeigt automatisch sortierte Tisch-Auslagen, Beutel, Ablage und abgeräumte 4er-Sets wie am echten Tisch.',
    controlsTv: 'Der TV zeigt alle Auslagen, Ablage und 4er-Sets groß an – private Bänkchen bleiben geheim auf jedem Handy.',
  },
  skyjo: {
    summary: 'Decke Karten in deinem 4×3-Raster auf (150 Karten, Werte −2 bis 12) und sammle möglichst wenige Punkte.',
    steps: [
      'Jeder erhält 12 verdeckte Karten. Deckt zu Beginn je 2 Karten auf – die höchste Summe beginnt.',
      'Am Zug nimmst du entweder die offene Ablagekarte (tauschen) oder ziehst vom Stapel (tauschen oder ablegen & 1 verdeckte Karte aufdecken).',
      'Drei gleiche offene Karten in einer senkrechten Spalte werden sofort auf die Ablage abgeräumt!',
      'Deckt jemand seine letzte Karte auf, haben alle anderen noch 1 letzten Zug. Hat der Beender nicht allein die niedrigste positive Summe, verdoppeln sich seine Rundenpunkte (×2).',
      'Sobald jemand 100 Punkte erreicht, endet das Spiel – die niedrigste Gesamtpunktzahl gewinnt!',
    ],
    controlsPhone: 'Starte mit 2 Karten, tippe Stapel oder Ablage an und dann ein Feld in deinem 4×3-Raster zum Tauschen oder Ablegen & Aufdecken.',
    controlsTable: 'Zeigt Stapel, Ablage und alle 4×3-Felder live für den ganzen Tisch.',
    controlsTv: 'Der TV zeigt alle Raster und Gesamtpunkte groß an – verdeckte und frisch gezogene Karten bleiben streng geheim.',
  },
  'ticket-to-ride': {
    summary: 'Zug-um-Zug-Kartentisch (110 Wagenkarten, 8 Farben + 14 Joker) mit 5er-Auslage, Ablage-Einmischen & Außen-Punkteleiste 0–99.',
    steps: [
      'Jeder startet mit 4 verdeckten Wagenkarten und wählt eine der 5 Spielerfarben: Blau, Gelb, Rot, Grün oder Schwarz.',
      'Am Zug ziehst du 2 Karten vom Stapel, aus der offenen 5er-Auslage oder gemischt (genommene Plätze werden sofort nachgefüllt).',
      'Lege Karten auf den offenen Ablagestapel ab – entweder frei oder direkt mit Strecke (1–7 Züge: 1→1, 2→2, 3→4, 4→7, 5→10, 6→15, 7→18 Punkte).',
      'Auf dem Tisch und über „Ablage einmischen“ kann der gesamte Ablagestapel jederzeit verdeckt wieder in den Stapel gemischt werden.',
      'Alle Punkte fahren live außenrum auf der 0–99 Punkteleiste (+100-Abzeichen ab 100 Punkten); Zielkarten & Korrekturen gehen über ± Tasten.',
    ],
    controlsPhone: 'Wähle Farbe, ziehe vom Stapel oder aus der 5er-Auslage, markiere Karten zum Abwerfen oder Zählen und mische bei Bedarf jederzeit die Ablage ein.',
    controlsTable: 'Zeigt Stapel, 5er-Auslage, Ablage, Handkarten-Anzahl und die 0–99 Außen-Punkteleiste mit direkten Bedien-Buttons.',
    controlsTv: 'Der TV zeigt die komplette 0–99 Punkteleiste, Stapel, 5er-Auslage, Ablage und Handkarten-Zahlen – deine Handkarten bleiben geheim.',
  },
  'color-match': {
    summary: 'Spiele als Erster alle Handkarten leer – passend nach Farbe, Zahl oder Aktionssymbol.',
    steps: [
      'Jeder startet mit 7 Karten; 1 Startkarte liegt offen auf der Ablage.',
      'Lege eine passende Karte ab oder ziehe eine Karte vom Stapel.',
      'Aussetzen, Richtungswechsel, +2, Wunsch & +4 spielt ihr nach euren Hausregeln.',
    ],
    controlsPhone: 'Wische eine Karte nach oben zum Spielen. Über TV & Spielleitung gibt es Richtungswechsel/Weiter.',
    controlsTable: 'Karten frei ziehen, vom Stapel nehmen und Runden mit dem Punkteblock werten.',
    controlsTv: 'Zeigt Stapel, Ablage und Zug-Highlight, während alle ihre Handkarten geheim halten.',
  },
  'texas-holdem': {
    summary: 'Kombiniere deine 2 geheimen Handkarten (kein Nachziehen) mit den 5 Gemeinschaftskarten um den Chip-Pot.',
    steps: [
      'Jeder startet mit genau 2 geheimen Karten und 1.000 Chips – Nachziehen ist gesperrt.',
      'Wähle Chips aus, nimm einzelne Chips bei Bedarf wieder zurück und lege deinen Einsatz erst mit Bestätigen auf den Tisch.',
      'Alle Einsätze und der fehlende Betrag zum Mitgehen stehen live auf Tisch und Handy.',
      'Decke Flop (3), Turn (1) und River (1) auf (Einsätze pro Runde starten neu, der Pot bleibt), lege deine Karten offen oder verdeckt in die Mitte und decke sie zum Showdown auf.',
    ],
    controlsPhone: 'Chips auswählen/zurücknehmen & setzen, Karten „Offen legen“ oder „Verdeckt legen“ und verdeckte Tischkarten mit einem Tipp aufdecken.',
    controlsTable: 'Zeigt Flop/Turn/River, Pot, höchstes Gebot, Mitgehen-Beträge sowie alle abgelegten Spieler-Karten mit Namensschild.',
    controlsTv: 'Sauberer Filztisch mit großen Gemeinschaftskarten, Einsätzen, Pot und Showdown-Karten.',
  },
  'mau-mau': {
    summary: 'Schneller 32er-Klassiker: Farbe oder Wert bedienen und zuerst alle Karten loswerden.',
    steps: [
      'Jeder bekommt 5 Karten; die oberste Karte startet offen in der Mitte.',
      'Lege passend ab oder ziehe eine Karte nach.',
      'Sonderregeln für 7 (+2), 8 (Aussetzen) und Bube (Farbwunsch) nach euren Hausregeln.',
    ],
    controlsPhone: 'Nach oben wischen zum Spielen, nach unten ziehen zum Nachziehen, doppeltippen zum Umdrehen.',
    controlsTable: 'Karten frei verschieben und Richtung/Zug direkt umschalten.',
    controlsTv: 'Übersichtliche Wohnzimmer-Ansicht mit Ablagestapel und aktivem Spieler.',
  },
  canasta: {
    summary: 'Freies Tisch-Canasta (108 Karten: 2×52 + 4 Joker) mit verdeckter Hand, offenen Tisch-Auslagen und freier Teamwahl.',
    steps: [
      'Automatisch verteilt: 15 Karten zu zweit, 13 zu dritt, 11 ab 4 Spielern, plus 1 offene Startkarte.',
      'Wählt jederzeit im Punkteblock frei Teams (Solo oder Team A–D) mit automatischer Teamsumme.',
      'Legt Karten frei in die offene Auslage-Zone oder nehmt den gesamten Ablagestoß mit 1 Tipp – ganz wie am echten Tisch.',
    ],
    controlsPhone: 'Wähle Karten aus und spiele sie frei aus oder tippe auf „Stoß“, um den ganzen Ablagestapel zu nehmen.',
    controlsTable: 'Große offene Auslage neben Zieh- und Ablagestapel zum freien Sortieren wie am echten Tisch.',
    controlsTv: 'Zeigt Team-Abzeichen, Handkarten-Anzahl, Ablagestoß und alle offenen Auslagen groß auf dem Fernseher.',
  },
  sandbox: {
    summary: 'Offener Kartentisch mit 52/32er Decks, freiem Ziehen, Würfelbecher und Punkteblock.',
    steps: [
      'Wähle jederzeit ein 52er oder 32er Deck im Spielleitungs-Menü.',
      'Verteile Karten, drehe sie offen/verdeckt um oder ziehe sie frei.',
      'Nutze Würfelbecher und Punkteblock für eigene Familienspiele.',
    ],
    controlsPhone: 'Karten offen oder verdeckt spielen, Züge rückgängig machen & TV steuern.',
    controlsTable: 'Volle Freiheit zum Ziehen, Austeilen, Mischen, Würfeln & Punkten.',
    controlsTv: 'Große freie Spielfläche, komplett von den Handys gesteuert.',
  },
};
