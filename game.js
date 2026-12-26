(() => {
  const $ = (id) => document.getElementById(id);
  const screens = ['introScreen', 'playScreen', 'dialogueScreen', 'endingScreen'];
  const sequences = ['△ ○ △ □', '○ □ △ ○', '□ △ ○ □'];
  const notes = [
    'Don’t let them make you forget the apartment with the blue door.',
    'The lift has a basement button. They told you this building has no basement.',
    'Mara’s badge opens the east stairwell. You wrote the code on your hand: 0417.',
  ];
  const conversations = [
    {
      title: 'A moment, employee.',
      text: 'Your hands hesitated on packet four. Did you notice anything unusual in the archive?',
      choices: [
        { text: '“No. I followed procedure exactly.”', compliance: 8, awakening: 2, reply: '“Good. Consistency keeps us safe.”' },
        { text: '“There was a voice inside one of the files.”', compliance: -7, awakening: 15, reply: '“There are no voices in company data. You should rest.”' },
        { text: '“I remember a blue door. Is that in my file?”', compliance: -9, awakening: 29, reply: '“Where did you hear that?” For a second, Mara looks frightened.' },
      ],
    },
    {
      title: 'You’re improving.',
      text: 'Mara studies your face instead of your report. “Have you been having dreams between shifts?”',
      choices: [
        { text: '“I don’t dream.”', compliance: 8, awakening: 2, reply: 'Mara marks something on her clipboard.' },
        { text: '“I keep hearing someone call me by another name.”', compliance: -7, awakening: 16, reply: '“That can happen during reintegration.” Her voice sounds rehearsed.' },
        { text: '“I’m not a new employee. I have a life outside this place.”', compliance: -10, awakening: 31, reply: 'Mara’s hand closes around her badge. “You remember.”' },
      ],
    },
    {
      title: 'Last check-in.',
      text: 'The lights flicker. Behind Mara, the east stairwell indicator glows green. “Tell me what you intend to do.”',
      choices: [
        { text: '“Finish my shift. I’m where I belong.”', compliance: 8, awakening: 2, reply: '“That is the right answer.” The stairwell light goes dark.' },
        { text: '“Give me my memories back.”', compliance: -8, awakening: 20, reply: '“I can’t. They made me forget too.”' },
        { text: '“I’m leaving. Come with me, Mara.”', compliance: -12, awakening: 36, reply: 'She looks at the exit, then at the camera. “I’ll hold the door.”' },
      ],
    },
  ];
  let state;
  let selected = null;
  let toastTimer;
  let audioContext = null;
  let drone = null;
  let droneGain = null;

  function freshState() {
    return { day: 0, compliance: 72, awakening: 12, processed: 0, noteFound: false, locked: false, batch: 0 };
  }
  function showScreen(id) {
    screens.forEach((screen) => $(screen).classList.toggle('active', screen === id));
  }
  function clamp(value) { return Math.max(0, Math.min(100, value)); }
  function updateMeters() {
    $('complianceValue').textContent = `${state.compliance}%`;
    $('awakeningValue').textContent = `${state.awakening}%`;
    $('complianceBar').style.width = `${state.compliance}%`;
    $('awakeningBar').style.width = `${state.awakening}%`;
    $('complianceBar').style.background = state.compliance < 25 ? '#b76557' : '';
    $('dayLabel').textContent = `SHIFT 0${state.day + 1} / 03`;
    $('taskProgress').textContent = `PACKET ${String(Math.min(state.processed + 1, 6)).padStart(2, '0')} OF 06`;
    [...$('dayDots').children].forEach((dot, i) => dot.classList.toggle('on', i <= state.day));
    if (state.compliance <= 0) endGame('reset');
    if (state.awakening >= 100) endGame('escape');
  }
  function toast(message) {
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
  }
  function packetsForDay(day) {
    const target = sequences[day];
    const otherA = sequences[(day + 1) % 3];
    const otherB = sequences[(day + 2) % 3];
    return [
      { seq: target, kind: 'archive' }, { seq: otherA, kind: 'ignore' },
      { seq: '△ ▧ △ □', kind: 'corrupt' }, { seq: otherB, kind: 'ignore' },
      { seq: target, kind: 'archive' }, { seq: '○ ▨ □ ○', kind: 'corrupt' },
    ];
  }
  function renderPackets() {
    const list = $('packetList');
    list.replaceChildren();
    const packets = packetsForDay(state.day);
    $('targetSequence').textContent = sequences[state.day];
    $('batchNumber').textContent = `0${state.day + 1}1-${String.fromCharCode(65 + state.batch)}`;
    packets.forEach((packet, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `packet${packet.kind === 'corrupt' ? ' corrupt' : ''}`;
      button.dataset.index = index;
      button.setAttribute('aria-label', `Packet ${index + 1}: ${packet.kind === 'corrupt' ? 'corrupted signal' : 'sequence'} ${packet.seq}`);
      button.innerHTML = `<span class="packet-id"><span>FILE ${String(index + 1).padStart(2, '0')}</span><span>${packet.kind === 'corrupt' ? 'ERR' : 'SIG'}</span></span><span class="packet-seq">${packet.seq}</span>${packet.kind === 'corrupt' ? '<span class="flag">CORRUPT</span>' : ''}`;
      button.addEventListener('click', () => selectPacket(index));
      list.append(button);
    });
    selected = null;
    updateMeters();
  }
  function selectPacket(index) {
    if (state.locked) return;
    selected = index;
    [...$('packetList').children].forEach((card, i) => card.classList.toggle('selected', i === index));
    $('terminalMessage').textContent = `FILE ${String(index + 1).padStart(2, '0')} SELECTED_`;
  }
  function route(action) {
    if (state.locked) return;
    if (selected === null) { toast('SELECT A DATA PACKET FIRST'); return; }
    const packets = packetsForDay(state.day);
    const packet = packets[selected];
    const right = packet.kind === action;
    if (right) {
      state.compliance = clamp(state.compliance + 1);
      if (action === 'archive') toast('MATCH CONFIRMED // ARCHIVED');
      else if (action === 'corrupt') toast('CORRUPTION ISOLATED');
      else toast('UNMATCHED SIGNAL LEFT UNTOUCHED');
    } else {
      state.compliance = clamp(state.compliance - 13);
      state.awakening = clamp(state.awakening + 4);
      toast('ROUTING ERROR // INCIDENT RECORDED');
    }
    const card = $('packetList').children[selected];
    card.classList.remove('selected');
    card.classList.add('done');
    card.disabled = true;
    card.insertAdjacentHTML('beforeend', `<span class="flag">${right ? 'FILED' : 'ERROR'}</span>`);
    state.processed++;
    selected = null;
    $('terminalMessage').textContent = right ? 'ROUTE ACCEPTED_' : 'ROUTE FLAGGED_';
    updateMeters();
    if (state.compliance <= 0 || state.awakening >= 100) return;
    $('taskProgress').textContent = `PACKET ${String(Math.min(state.processed + 1, 6)).padStart(2, '0')} OF 06`;
    if (state.processed === 3 && !state.noteFound) revealNote();
    if (state.processed >= 6) {
      state.locked = true;
      setTimeout(openDialogue, 650);
    }
  }
  function revealNote() {
    state.noteFound = true;
    state.awakening = clamp(state.awakening + 8);
    $('noteLabel').textContent = 'FOUND ON YOUR DESK';
    $('noteText').textContent = notes[state.day];
    $('noteCard').classList.remove('waiting');
    $('noteCard').classList.add('note-reveal');
    $('footerMessage').textContent = 'UNAUTHORIZED ITEM DETECTED';
    $('terminalMessage').textContent = 'LOCAL FILE FOUND // 08—14_';
    toast('A MEMORY RETURNS // AWAKENING +8');
    updateMeters();
  }
  function openDialogue() {
    if (!document.getElementById('playScreen').classList.contains('active')) return;
    const convo = conversations[state.day];
    $('dialogueTitle').textContent = convo.title;
    $('dialogueText').textContent = convo.text;
    const choices = $('choiceList');
    choices.replaceChildren();
    convo.choices.forEach((choice, index) => {
      const button = document.createElement('button');
      button.className = 'choice-button';
      button.innerHTML = `<span>0${index + 1}</span>${choice.text}`;
      button.addEventListener('click', () => chooseResponse(choice));
      choices.append(button);
    });
    showScreen('dialogueScreen');
  }
  function chooseResponse(choice) {
    state.compliance = clamp(state.compliance + choice.compliance);
    state.awakening = clamp(state.awakening + choice.awakening);
    if (state.awakening >= 100) { updateMeters(); return; }
    if (state.compliance <= 0) { updateMeters(); return; }
    if (state.day === 2) {
      // The final shift is the last chance: if the employee is close, Mara's confession fills in the missing pieces.
      if (state.awakening >= 88 && choice.awakening > 10) state.awakening = 100;
      updateMeters();
      if (state.awakening >= 100) return;
      endGame('ordinary', choice.reply);
      return;
    }
    state.day++;
    state.processed = 0;
    state.noteFound = false;
    state.locked = false;
    state.batch++;
    $('headerStatus').textContent = `SHIFT 0${state.day + 1} // DATA PROCESSING`;
    $('footerMessage').textContent = 'ALL SYSTEMS NOMINAL';
    $('deskClock').textContent = state.day === 1 ? '09:02' : '10:16';
    $('clock').textContent = state.day === 1 ? '09:02 AM' : '10:16 AM';
    renderPackets();
    showScreen('playScreen');
  }
  function endGame(type, supervisorReply = '') {
    if (!state || $('endingScreen').classList.contains('active')) return;
    state.locked = true;
    const escape = type === 'escape';
    $('endingEmblem').textContent = escape ? '↗' : type === 'reset' ? 'N' : '•';
    $('endingEyebrow').textContent = escape ? 'UNAUTHORIZED EXIT / MEMORY RESTORED' : type === 'reset' ? 'PERSONNEL STATUS / RESET' : 'PERSONNEL STATUS / SHIFT COMPLETE';
    $('endingTitle').textContent = escape ? 'The door opens inward.' : type === 'reset' ? 'You are back at your desk.' : 'The shift is over.';
    $('endingText').textContent = escape
      ? 'The stairwell smells like rain. Somewhere beyond the building, a life waits with its lights on. Behind you, Mara holds the door until the cameras turn away. You remember your name.'
      : type === 'reset'
        ? 'A soft chime. A familiar desk. The missing hours have been filed as a routine adjustment. NeuroCorp thanks you for your continued cooperation.'
        : `${supervisorReply || 'Mara closes your file. The east stairwell stays locked.'} You leave the workstation with questions still humming beneath the fluorescent lights.`;
    $('endingStats').innerHTML = `<div><b>${state.compliance}%</b>COMPLIANCE</div><div><b>${state.awakening}%</b>AWAKENING</div><div><b>0${state.day + 1}/03</b>SHIFTS SEEN</div>`;
    $('restartButton').textContent = escape ? 'PLAY AGAIN' : 'TRY AGAIN';
    $('restartButton').innerHTML = `${escape ? 'PLAY AGAIN' : 'TRY AGAIN'} <span>→</span>`;
    showScreen('endingScreen');
  }
  function startGame() {
    state = freshState();
    $('headerStatus').textContent = 'SHIFT 01 // DATA PROCESSING';
    $('footerMessage').textContent = 'ALL SYSTEMS NOMINAL';
    $('noteLabel').textContent = 'DESK INVENTORY // CLEARED';
    $('noteText').textContent = 'No personal items are permitted at your workstation.';
    $('noteCard').classList.add('waiting');
    $('noteCard').classList.remove('note-reveal');
    $('deskClock').textContent = '08:14';
    $('clock').textContent = '08:14 AM';
    renderPackets();
    showScreen('playScreen');
  }
  $('startButton').addEventListener('click', startGame);
  $('restartButton').addEventListener('click', () => { showScreen('introScreen'); $('headerStatus').textContent = 'EMPLOYEE ORIENTATION'; });
  $('archiveButton').addEventListener('click', () => route('archive'));
  $('isolateButton').addEventListener('click', () => route('corrupt'));
  const ignoreButton = document.createElement('button');
  ignoreButton.type = 'button';
  ignoreButton.className = 'route-button';
  ignoreButton.id = 'ignoreButton';
  ignoreButton.innerHTML = '<span>—</span> LEAVE UNTOUCHED';
  ignoreButton.addEventListener('click', () => route('ignore'));
  $('archiveButton').parentElement.insertBefore(ignoreButton, $('isolateButton'));
  $('helpButton').addEventListener('click', () => toast('MATCH = ARCHIVE  /  CORRUPT = ISOLATE  /  OTHER = LEAVE'));
  document.addEventListener('keydown', (event) => {
    if (event.key === '1') route('archive');
    if (event.key === '2') route('corrupt');
    if (event.key === '3') route('ignore');
    if (event.key === 'Escape' && $('dialogueScreen').classList.contains('active')) toast('A RESPONSE IS REQUIRED');
  });
  $('soundToggle').addEventListener('click', () => {
    if (!audioContext) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) { toast('AMBIENT AUDIO UNAVAILABLE'); return; }
      audioContext = new AudioCtx();
      drone = audioContext.createOscillator();
      droneGain = audioContext.createGain();
      drone.type = 'sine'; drone.frequency.value = 54; droneGain.gain.value = 0;
      drone.connect(droneGain); droneGain.connect(audioContext.destination); drone.start();
    }
    if (audioContext.state === 'suspended') audioContext.resume();
    const on = $('soundToggle').dataset.on !== 'true';
    $('soundToggle').dataset.on = String(on);
    droneGain.gain.setTargetAtTime(on ? 0.018 : 0, audioContext.currentTime, .15);
    $('soundToggle').textContent = on ? '◖)))' : '◖))';
    toast(on ? 'AMBIENT HUM ON' : 'AMBIENT HUM OFF');
  });
})();
