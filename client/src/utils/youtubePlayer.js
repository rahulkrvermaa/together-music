let apiPromise = null;
let playerInstance = null;
let readyPromise = null;
let activeCallbacks = {};
let pollInterval = null;

function ensureContainer() {
  if (typeof document === 'undefined') return null;
  let wrapper = document.getElementById('together-yt-wrapper');
  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.id = 'together-yt-wrapper';
    wrapper.style.cssText =
      'position:fixed;right:0;bottom:0;width:200px;height:200px;opacity:0.001;pointer-events:none;overflow:hidden;z-index:-1;';
    const inner = document.createElement('div');
    inner.id = 'together-yt-player';
    wrapper.appendChild(inner);
    document.body.appendChild(wrapper);
  }
  return 'together-yt-player';
}

function loadYouTubeApi() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;

  apiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') prev();
      resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      apiPromise = null;
      window.onYouTubeIframeAPIReady = prev;
      script.remove();
      reject(new Error('Failed to load YouTube IFrame API'));
    };
    document.head.appendChild(script);
  });

  return apiPromise;
}

function startPolling() {
  if (pollInterval) return;
  pollInterval = setInterval(() => {
    if (!playerInstance || typeof playerInstance.getCurrentTime !== 'function') return;
    const state = playerInstance.getPlayerState?.();
    if (state === 1) {
      activeCallbacks.onTimeUpdate?.(playerInstance.getCurrentTime() || 0);
      const dur = playerInstance.getDuration?.() || 0;
      if (dur > 0) activeCallbacks.onDuration?.(dur);
    }
  }, 400);
}

function stopPolling() {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}

export async function ensureYouTubePlayer(callbacks = {}) {
  activeCallbacks = callbacks;
  if (playerInstance && readyPromise) {
    await readyPromise;
    return playerInstance;
  }

  const YT = await loadYouTubeApi();
  if (readyPromise) return readyPromise;
  const elId = ensureContainer();

  readyPromise = new Promise((resolve) => {
    playerInstance = new YT.Player(elId, {
      height: '200',
      width: '200',
      playerVars: {
        autoplay: 0,
        controls: 0,
        disablekb: 1,
        fs: 0,
        modestbranding: 1,
        rel: 0,
        playsinline: 1,
      },
      events: {
        onReady: () => resolve(playerInstance),
        onStateChange: (event) => {
          const YTState = window.YT?.PlayerState;
          if (!YTState) return;
          if (event.data === YTState.BUFFERING) {
            activeCallbacks.onBuffering?.(true);
          } else if (event.data === YTState.PLAYING) {
            activeCallbacks.onBuffering?.(false);
            activeCallbacks.onPlaying?.();
            const dur = playerInstance?.getDuration?.() || 0;
            if (dur > 0) activeCallbacks.onDuration?.(dur);
            startPolling();
          } else if (event.data === YTState.PAUSED) {
            activeCallbacks.onBuffering?.(false);
            activeCallbacks.onPause?.();
            stopPolling();
          } else if (event.data === YTState.ENDED) {
            activeCallbacks.onBuffering?.(false);
            activeCallbacks.onPause?.();
            stopPolling();
            activeCallbacks.onEnded?.();
          }
        },
        onAutoplayBlocked: () => activeCallbacks.onAutoplayBlocked?.(),
        onError: () => {
          stopPolling();
          activeCallbacks.onBuffering?.(false);
          activeCallbacks.onError?.('This YouTube track cannot be embedded. Try another track.');
        },
      },
    });
  });

  return readyPromise;
}

export function getYouTubePlayerSync() {
  return playerInstance;
}
