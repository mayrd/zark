import type { RoomErrorCode, SupportedLocale, TableEdge } from '@zark/shared';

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
  errors: Record<RoomErrorCode, string> & {
    CONNECTION_LOST: string;
    ROOM_EXPIRED: string;
  };
}
