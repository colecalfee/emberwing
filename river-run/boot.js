// Keep the launch error visible if WebGL or a required module isn't available.
import('./game.js').catch(error => {
  const loading = document.getElementById('loading');
  loading.hidden = false;
  loading.textContent = 'The valley could not load. Reload this page with WebGL 2 enabled.';
  console.error(error);
});
