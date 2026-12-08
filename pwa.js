'use strict';

if ('serviceWorker' in navigator && window.isSecureContext && location.protocol !== 'file:') {
  const hadController = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((registration) => {
    registration.update();
    window.setInterval(() => registration.update(), 60 * 60 * 1000);
  }).catch((error) => {
    console.error('Could not enable offline use:', error);
  });

  if (hadController) {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      location.reload();
    });
  }
}
