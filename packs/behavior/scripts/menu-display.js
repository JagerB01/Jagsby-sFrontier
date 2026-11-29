const bookSessions = new WeakMap();

function playBook(player, sound) {
  try { player.playSound(sound, { volume: 0.7 }); } catch { /* Feedback must never obstruct a form. */ }
}

// Only the initial block click starts feedback. A map refresh or another form
// shown by the response handler continues the session without replaying it.
export async function displayMenu(player, form, system, { stationInteraction, maxBusyRetries = 3 } = {}) {
  if (stationInteraction) {
    bookSessions.set(player, { request: 0, started: false, answered: false });
    try {
      player.playAnimation('animation.jagsby_frontier.station_interact', {
        blendOutTime: 0, stopExpression: 'query.any_animation_finished',
      });
    } catch { /* Feedback must never obstruct a form. */ }
  }
  const session = bookSessions.get(player);
  const request = session && ++session.request;
  const isCurrent = () => bookSessions.get(player) === session && session.request === request;

  function openFeedback() {
    if (!isCurrent() || session.started) return;
    session.started = true;
    playBook(player, 'item.book.page_turn');
  }

  try {
    for (let attempt = 0; attempt <= maxBusyRetries; attempt++) {
      const pending = form.show(player);
      let waiting = true;
      if (session && !session.started) {
        system.run(() => { if (waiting) openFeedback(); });
      }
      let response;
      try { response = await pending; } finally { waiting = false; }
      if (response.cancelationReason !== 'UserBusy') {
        if (session) {
          session.answered = true;
          openFeedback();
        }
        return response;
      }
      if (attempt < maxBusyRetries) {
        await new Promise(resolve => system.runTimeout(resolve, 10));
      }
    }
    player.sendMessage('§eThe menu is busy. Close other screens and interact again.');
    return { canceled: true };
  } finally {
    if (session) {
      // Run after the caller handles the response and issues any follow-up form.
      system.run(() => {
        if (!isCurrent()) return;
        bookSessions.delete(player);
        if (session.answered && session.started) playBook(player, 'item.book.put');
      });
    }
  }
}
