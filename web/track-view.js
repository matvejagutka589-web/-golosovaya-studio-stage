import {timeline} from './montage.js';

function timecode(seconds) {
  const minutes = Math.floor(seconds/60);
  return minutes + ':' + String(Math.floor(seconds)%60).padStart(2,'0');
}

export function setupTrackView(player,canvas,seek,markers) {
  let track;
  let peaks = [];
  let ranges = [];
  function draw() {
    const width = canvas.width;
    const height = canvas.height;
    const context = canvas.getContext('2d');
    context.clearRect(0,0,width,height);
    if (!track?.samples.length) return;
    const duration = track.samples.length/track.rate;
    const cursor = Math.min(width,width * player.currentTime/duration);
    const middle = height/2;
    for (const range of ranges.slice(1)) {
      const x = width * range.start/duration;
      context.fillStyle = '#8c79bd';
      context.fillRect(x,4,1,height-8);
    }
    for (const [index,peak] of peaks.entries()) {
      const x = index*3;
      const amplitude = Math.max(1,peak * middle * .9);
      context.fillStyle = x < cursor ? '#d5fa90' : '#647f59';
      context.fillRect(x,middle-amplitude,2,amplitude*2);
    }
    context.fillStyle = '#d5fa90';
    context.fillRect(cursor,0,1,height);
  }

  function measure() {
    const {width,height} = canvas.getBoundingClientRect();
    if (!width || !height || !track) return;
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    const columns = Math.max(1,Math.ceil(width/3));
    const size = track.samples.length;
    peaks = Array.from({length:columns},(_,index) => {
      const start = Math.floor(index*size/columns);
      const end = Math.floor((index+1)*size/columns);
      let value = 0;
      for (let i=start;i<end;i++) value = Math.max(value,Math.abs(track.samples[i]));
      return value/32768;
    });
    draw();
  }

  function updateCursor() {
    seek.value = String(player.currentTime || 0);
    seek.setAttribute('aria-valuetext',timecode(player.currentTime || 0));
    draw();
  }
  player.addEventListener('timeupdate',updateCursor);
  player.addEventListener('loadedmetadata',updateCursor);
  seek.addEventListener('input',() => {
    if (Number.isFinite(player.duration)) player.currentTime = Number(seek.value);
    updateCursor();
  });
  new ResizeObserver(measure).observe(canvas);
  return (audio,take) => {
    track = audio;
    ranges = take ? timeline(take) : [];
    if (!audio) { peaks = []; markers.replaceChildren(); draw(); return; }
    seek.max = String(audio.samples.length/audio.rate);
    seek.value = '0';
    markers.replaceChildren(...ranges.map(({start},index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'outline-button';
      button.textContent = (index+1) + ' · ' + timecode(start);
      button.setAttribute('aria-label','К фрагменту ' + (index+1) + ', ' + timecode(start));
      button.addEventListener('click',() => {
        if (Number.isFinite(player.duration)) player.currentTime = start;
      });
      return button;
    }));
    measure();
  };
}
