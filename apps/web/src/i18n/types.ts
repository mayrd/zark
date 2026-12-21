import type {
  BuiltInGamePackId,
  RoomErrorCode,
  SupportedLocale,
  TableEdge,
  TabletopErrorCode,
  YahtzeeCategory,
} from '@zark/shared';
import type { GameRulesCopy } from './rules/en';

export type Locale = SupportedLocale;

export const SUPPORTED_LOCALES: readonly { code: Locale; shortLabel: string; nativeName: string }[] =
  [
    { code: 'en', shortLabel: 'EN', nativeName: 'English' },
    { code: 'de', shortLabel: 'DE', nativeName: 'Deutsch' },
    { code: 'es', shortLabel: 'ES', nativeName: 'Español' },
    { code: 'fr', shortLabel: 'FR', nativeName: 'Français' },
  ] as const;

export interface TranslationDict {
  app: {
    tagline: string;
    subtitle: string;
    connected: string;
    connecting: string;
    disconnected: string;
    languageLabel: string;
    diagnosticsButton: string;
  };
  start: {
    heroTitle: string;
    heroDescription: string;
    createRoomTitle: string;
    createRoomDescription: string;
    createRoomAction: string;
    joinRoomTitle: string;
    joinRoomDescription: string;
    joinRoomAction: string;
    joinDeepLinkTitle: string;
    joinDeepLinkSubtitle: string;
    roleLabel: string;
    roleTable: string;
    roleTableHint: string;
    rolePlayer: string;
    rolePlayerHint: string;
    useAsTableInstead: string;
    useAsPlayerInstead: string;
    roomCodeLabel: string;
    roomCodePlaceholder: string;
    nicknameLabel: string;
    nicknamePlaceholder: string;
    accentColorLabel: string;
    joinAsSpectator: string;
    backToStart: string;
    creating: string;
    joining: string;
    reconnecting: string;
  };
  lobby: {
    title: string;
    roomCodeLabel: string;
    scanToJoin: string;
    copyLink: string;
    linkCopied: string;
    launchTabletop: string;
    leaveRoom: string;
    tableScreensCount: string;
    playersCount: string;
    spectatorsCount: string;
    youBadge: string;
    awayBadge: string;
    onlineBadge: string;
    sitHere: string;
    spectatingNotice: string;
    takeSeat: string;
    moveToSpectator: string;
    removeAwayPlayer: string;
    noTableScreenBanner: string;
    tableScreenRoleBadge: string;
    playerRoleBadge: string;
    seatingHint: string;
    waitingForPlayers: string;
  };
  tabletop: {
    activeTitle: string;
    backToLobby: string;
    showQr: string;
    communitySurfaceTitle: string;
    communitySurfaceSubtitle: string;
    secretHandTitle: string;
    secretHandSubtitle: string;
    swipeUpHint: string;
    swipeDownHint: string;
    doubleTapHint: string;
    toggleTableView: string;
    hideTableView: string;
    phonesOnlyActive: string;
    wakeLockOn: string;
    spectatorBanner: string;
    seatedAt: string;
    changeSeat: string;
    closeSeatPicker: string;
    readyForM2Badge: string;
    deck52: string;
    deck32: string;
    dealLabel: string;
    shuffle: string;
    recallAll: string;
    flatTableMode: string;
    drawPile: string;
    cardsCount: string;
    drawCard: string;
    pullDownToDraw: string;
    releaseToSend: string;
    dropToPullHand: string;
    sortHand: string;
    privacyShield: string;
    privacyShieldOn: string;
    privacyTapToReveal: string;
    hiddenPlayBadge: string;
    selectedCount: string;
    clearSelection: string;
    sendSelected: string;
    emptyHandHint: string;
    emptyTableHint: string;
    takeDiscardPile: string;
    takeDiscardShort: string;
    takeDiscardFor: string;
    canastaOpeningHint: string;
    canastaRedThreeHint: string;
    canastaPureBadge: string;
    canastaMixedBadge: string;
    enterFullscreen: string;
    exitFullscreen: string;
  };
  qrModal: {
    title: string;
    subtitle: string;
    close: string;
    copyLink: string;
    copied: string;
  };
  diagnostics: {
    title: string;
    subtitle: string;
    close: string;
    ping: string;
    burst: string;
    testing: string;
    transport: string;
    wsWarning: string;
    latestRtt: string;
    averageRtt: string;
    liveDevices: string;
    activeRooms: string;
    sqliteStatus: string;
    publicUrl: string;
    detectedOrigin: string;
    trustProxy: string;
    uptime: string;
    waitingEcho: string;
  };
  edges: Record<TableEdge, string>;
  accents: Record<string, string>;
  library: {
    title: string;
    subtitle: string;
    filterAll: string;
    categories: {
      board: string;
      dice: string;
      party: string;
      action: string;
      casino: string;
      classic: string;
      'trick-taking': string;
      sandbox: string;
    };
    playersRange: string;
    minutesUnit: string;
    launchGame: string;
    seatingToggleShow: string;
    seatingToggleHide: string;
  };
  games: Record<BuiltInGamePackId, { title: string; description: string }>;
  rules: Record<BuiltInGamePackId, GameRulesCopy>;
  rulesUi: {
    howToPlay: string;
    stepsHeading: string;
    controlsHeading: string;
    devicePhone: string;
    deviceTable: string;
    deviceTv: string;
    customFallback: string;
  };
  yahtzee: {
    categories: Record<YahtzeeCategory, string>;
    upperSection: string;
    upperSubtotal: string;
    upperBonus: string;
    lowerSection: string;
    lowerTotal: string;
    grandTotal: string;
    rollsLeft: string;
    rollDice: string;
    holdHint: string;
    scratchConfirm: string;
    rollFirstHint: string;
    gameFinished: string;
    winnerLabel: string;
    soloSheet: string;
    scoreAction: string;
    extraRollHint: string;
    overwriteConfirm: string;
  };
  wordAgents: {
    redTeam: string;
    blueTeam: string;
    spymaster: string;
    operative: string;
    keycardTitle: string;
    privacyHide: string;
    privacyReveal: string;
    clueWordPlaceholder: string;
    clueCountLabel: string;
    giveClue: string;
    waitingClue: string;
    guessesLeft: string;
    unlimitedGuesses: string;
    endTurn: string;
    tapConfirmReveal: string;
    tapConfirmHide: string;
    outOfTurnClueHint: string;
    assassinLabel: string;
    neutralLabel: string;
    redWins: string;
    blueWins: string;
    assassinReason: string;
    allFoundReason: string;
    teamTurn: string;
    chooseTeamRole: string;
    spymasterHint: string;
  };
  tileRummy: {
    bagLabel: string;
    tableMelds: string;
    noMeldsYet: string;
    yourRack: string;
    validRun: string;
    validGroup: string;
    customMeld: string;
    playMeld: string;
    addToMeld: string;
    returnTile: string;
    drawTile: string;
    undoTurn: string;
    endTurn: string;
    finishWin: string;
    sortColor: string;
    sortNumber: string;
    winnerBanner: string;
    rackRows: string;
    rackStrip: string;
    selectTilesHint: string;
    meldPrefix: string;
    discardPile: string;
    discardTile: string;
    takeDiscard: string;
    emptyDiscard: string;
    tapMeldToAdd: string;
    tapTileToReturn: string;
    addHereBadge: string;
    clearedSetsLabel: string;
    undoShort: string;
    drawShort: string;
    endTurnShort: string;
  };
  zones: Record<
    'draw' | 'discard' | 'flop' | 'turn' | 'river' | 'pot' | 'blind' | 'trump' | 'trick' | 'melds',
    string
  >;
  assisted: {
    round: string;
    newRound: string;
    turn: string;
    nextTurn: string;
    reverse: string;
    fourColorSuits: string;
    scoreboard: string;
    pot: string;
    yourChips: string;
    allIn: string;
    awardPot: string;
    awardPotTo: string;
    resetChips: string;
    dealFlop: string;
    dealTurn: string;
    dealRiver: string;
    boardComplete: string;
    claimTrick: string;
    claimTrickFor: string;
    tricks: string;
    bid: string;
    score: string;
    teamLabel: string;
    teamSolo: string;
    teamTotalsHeading: string;
    finishWizardRound: string;
    wizardFormulaHint: string;
    history: string;
    noRoundsYet: string;
    close: string;
  };
  displayScale: {
    buttonLabel: string;
    title: string;
    textSize: string;
    itemSize: string;
    smaller: string;
    bigger: string;
    reset: string;
    presetCompact: string;
    presetDefault: string;
    presetLarge: string;
    presetTv: string;
  };
  board: {
    rollDie: string;
    swipeUpToRoll: string;
    bonusRoll: string;
    noValidMoves: string;
    pawnLabel: string;
    statusHome: string;
    statusTrack: string;
    statusFinish: string;
    actionExitHome: string;
    actionCapture: string;
    actionFinish: string;
    actionMove: string;
    freeStepBadge: string;
    dragHint: string;
    winnerBanner: string;
    spectatingBoard: string;
    diceTray: string;
    rollAll: string;
    total: string;
    tapToHold: string;
    locked: string;
    showBoard: string;
    hideBoard: string;
  };
  themes: {
    title: string;
    walnut: string;
    sunlit: string;
    midnight: string;
  };
  avatars: Record<'fox' | 'owl' | 'bear' | 'cat' | 'turtle' | 'star' | 'crown' | 'rocket', string> & {
    pickerLabel: string;
  };
  options: {
    buttonLabel: string;
    title: string;
    soundLabel: string;
    soundOn: string;
    soundOff: string;
    displaySection: string;
    tableSection: string;
    diagnosticsLink: string;
  };
  errors: Record<RoomErrorCode | TabletopErrorCode, string> & {
    CONNECTION_LOST: string;
    ROOM_EXPIRED: string;
    REMOVED_FROM_ROOM: string;
  };
  ux: {
    // Group A: Start 3-mode & deep link
    startCenterScreen: string;
    startCenterScreenDesc: string;
    startPhonesOnly: string;
    startPhonesOnlyDesc: string;
    roomPreviewOnline: string;
    roomPreviewPhonesOnly: string;
    roomPreviewNotFound: string;
    roomPreviewChecking: string;
    roomPreviewInGame: string;
    roomPreviewInLobby: string;
    normalizedCodeHint: string;
    joinDirectlyCta: string;
    quickJoinAs: string;

    // Group B: Lobby
    resumeActiveGame: string;
    resumeActiveGameHint: string;
    readyToPlay: string;
    soloDemo: string;
    needsPlayers: string;
    tableSeatMapHint: string;
    showQr: string;
    hideQr: string;
    enlargeQr: string;
    joinUrlLabel: string;
    shareInvite: string;
    copyCode: string;
    codeCopied: string;
    linkCopied: string;
    copyFailed: string;
    editProfile: string;
    hideProfile: string;
    fullscreen: string;
    exitFullscreen: string;
    awayBadge: string;
    removeAwayPlayer: string;
    assignSeat: string;
    unseatPlayer: string;

    // Group C: Tabletop & Phones-Only
    viewSplit: string;
    viewTable: string;
    viewHand: string;
    tableControls: string;
    cleanMode: string;
    exitCleanMode: string;
    yourTurn: string;
    playerTurn: string;
    tapAgainConfirm: string;
    setWizardBid: string;
    oneCardLeft: string;
    scanQrToDeal: string;
    tvConnectedToast: string;
    tvDisconnectedToast: string;
    hideTableAction: string;
    allInConfirm: string;
    pullToHand: string;
    doubleTapFlipTip: string;
    dismissTip: string;
    spectateLabel: string;
    seatControls: string;
    emptyScoreboardHint: string;
    liveBetLabel: string;
    bidProgressLabel: string;
    scoreShortLabel: string;
    showGestures: string;
    hideGestures: string;
    moveCardLeft: string;
    moveCardRight: string;
    shortBack: string;
    shortTable: string;
    shortBoard: string;
    shortScore: string;
    shortSeat: string;
    handLayoutRows: string;
    handLayoutStrip: string;
    handScrollHint: string;
    yourSeatSection: string;
    endTurn: string;
    playFaceDown: string;
    playFaceUp: string;
    flipCard: string;
    undoPlay: string;
    undoPlayAria: string;
    newCardBadge: string;

    // Group D: Ludo & Pieces
    cornerRed: string;
    cornerBlue: string;
    cornerGreen: string;
    cornerYellow: string;
    bonusRollBanner: string;
    capturedBanner: string;
    wizardCard: string;
    jesterCard: string;
    jokerCard: string;
    dieAriaLabel: string;
    hiddenCardLabel: string;

    // Group E: Shell / Banners / Accessibility / Diagnostics
    serverAndProxy: string;
    refreshDiagnostics: string;
    documentTitle: string;
    reconnectingBanner: string;
    offlineBanner: string;
    removedFromRoomBanner: string;
    dismissNotification: string;
    keyboardShortcutsHint: string;
    closeDialog: string;
    shareRoomText: string;
    shareRoomTitle: string;
    seatRequiredError: string;

    // Group F: Passive TV Display & Phone Remote / Dealer Controls
    tvLobbyScanPrompt: string;
    tvLobbyPickGamePrompt: string;
    tvLobbyPausedGameHint: string;
    tvPairCodePrompt: string;
    tvPairCodeLabel: string;
    tvCloseFromPhoneHint: string;
    tvControlledFromPhones: string;
    tvNewRoundFromPhoneHint: string;
    connectTv: string;
    connectTvHint: string;
    tvCodePlaceholder: string;
    linkTvAction: string;
    tvLinkedSuccess: string;
    tvRemoteShort: string;
    tvAndDealerTitle: string;
    dealerTab: string;
    tvRemoteTab: string;
    showQrOnTv: string;
    hideQrOnTv: string;
    showScoreboardOnTv: string;
    hideScoreboardOnTv: string;
    cleanTvMode: string;
    tvSound: string;
    tvAudioAutoplayNote: string;
    tvZoom: string;
    tvTextSize: string;
    tvTheme: string;
    tvLanguage: string;
    tvCardRotation: string;
    tvCardRotationUpright: string;
    tvCardRotationSeats: string;
    controlTableLive: string;
    controllingTvLive: string;
    manageSeats: string;

    // Group G: Security, Custom Packs, Saved Games & Game-Night History
    lobbyPinLabel: string;
    lobbyPinPlaceholder: string;
    customPackBadge: string;
    historyButton: string;
    historyModalTitle: string;
    historyTabSaves: string;
    historyTabLeaderboard: string;
    saveGameLabelPlaceholder: string;
    saveGameAction: string;
    savedGameSuccess: string;
    noSavedGames: string;
    loadSaveAction: string;
    loadedSaveSuccess: string;
    deleteSaveAction: string;
    deletedSaveSuccess: string;
    leaderboardTitle: string;
    leaderboardWins: string;
    leaderboardPoints: string;
    matchLogTitle: string;
    noHistoryYet: string;
    logCurrentScores: string;
    historyLoggedSuccess: string;
    winnerLabel: string;
    savedPlayersLabel: string;

    // Group H: Guided Card-Throw Aiming & Table-Edge Hand Counts
    aimDropOn: string;
    aimDropTable: string;
    aimDragToAim: string;
    aimPullDownCancel: string;
    aimingBadge: string;
    handCardsAria: string;
  };
}
