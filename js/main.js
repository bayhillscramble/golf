// Starts the app: first the things every page relies on, then the account, then the first screen.
import { checkTextSignIn, textSignIn, watchSession } from './cloud/account.js';
import { noteVisits } from './cloud/clubhouse.js';
import { uid } from './cloud/client.js';
import { Live } from './cloud/live.js';
import { Photos } from './hole-photos.js';
import { Store } from './store.js';
import { startActions } from './actions.js';
import { startLiveRounds } from './live-rounds.js';
import { startOpenRounds } from './open-rounds.js';
import { startPhotoViews } from './photo-views.js';
import { render, startScreen } from './screen.js';
import { startSheets } from './sheets.js';
import { startShots } from './shots.js';
import { startToast } from './toast.js';
import { startTrends } from './trends.js';
import { startUpdates } from './updates.js';

// The order matters: an invite link is read before the screen reacts to the address changing
startToast();
startLiveRounds();
startSheets();
startScreen();
startActions();

if (uid) {
  startTrends();
  startShots();
  startPhotoViews();
  watchSession();
  Live.begin();
  Photos.start();
  noteVisits();
  render();
  Store.start();
  startOpenRounds();
} else {
  const before = textSignIn.on;
  render();
  checkTextSignIn().then(() => textSignIn.on !== before && render());
}

startUpdates();
