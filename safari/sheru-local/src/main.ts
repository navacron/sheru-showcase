import './styles.css';
import { Game } from './game';

/** Show a friendly, actionable message when 3D graphics can't start. */
function showFatal(message: string) {
  const el = document.createElement('div');
  el.className = 'overlay';
  el.style.zIndex = '20';
  el.innerHTML = `
    <div class="card">
      <h1>😿 Graphics problem</h1>
      <p class="desc"></p>
      <p class="desc" style="font-size:0.8rem;opacity:0.8"></p>
    </div>`;
  el.querySelector('.desc')!.textContent = message;
  el.querySelectorAll('.desc')[1]!.textContent =
    'In Chrome: Settings → System → "Use graphics acceleration when available", then restart the browser. ' +
    'You can check browser support at chrome://gpu.';
  document.getElementById('app')!.appendChild(el);
  document.getElementById('title-screen')?.classList.add('hidden');
}

function webgl2Available(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

if (!webgl2Available()) {
  showFatal('This browser could not create a WebGL2 context, so the 3D savanna cannot be drawn.');
} else {
  try {
    new Game();
  } catch (err) {
    console.error(err);
    showFatal(`The 3D engine failed to start: ${err instanceof Error ? err.message : String(err)}`);
  }
}