'use strict';

const scorecard = document.querySelector('#scorecard');
const roundDate = scorecard.elements.namedItem('date');
const roundTime = scorecard.elements.namedItem('time');
const holeCount = scorecard.elements.namedItem('holeCount');
const puttsPerHole = scorecard.elements.namedItem('puttsPerHole');
const distance = scorecard.elements.namedItem('distance');
const holeGrid = document.querySelector('#holes');
const scorecardStatus = document.querySelector('#scorecard-status');
const finishButton = scorecard.querySelector('button');
const holeFields = [];

const roundDefaults = new URLSearchParams(location.search);
const editIndexParam = roundDefaults.get('edit');
const editIndex = editIndexParam !== null && /^\d+$/.test(editIndexParam) ? Number(editIndexParam) : null;
let editRound = null;
if (roundDefaults.has('round')) {
  try {
    editRound = JSON.parse(roundDefaults.get('round'));
  } catch (error) {
    console.error('Could not read the round to edit:', error);
  }
}

const roundDefaultsStorageKey = 'putt-tracker-round-defaults';

function getSavedRoundDefaults() {
  const fallback = { holes: 9, putts: 2, distance: 20 };
  try {
    const saved = JSON.parse(localStorage.getItem(roundDefaultsStorageKey));
    if (!saved) return fallback;
    return {
      holes: isCount(saved.holes) && saved.holes >= 1 && saved.holes <= maxHoles ? saved.holes : fallback.holes,
      putts: isCount(saved.putts) ? saved.putts : fallback.putts,
      distance: typeof saved.distance === 'number' && saved.distance >= 0 ? saved.distance : fallback.distance,
    };
  } catch {
    return fallback;
  }
}

const savedDefaults = getSavedRoundDefaults();

if (!roundDefaults.has('edit')) {
  holeCount.value = String(savedDefaults.holes);
  puttsPerHole.value = String(savedDefaults.putts);
  distance.value = String(savedDefaults.distance);
}

function updateHoles() {
  const count = holeCount.valueAsNumber;
  if (!holeCount.validity.valid) return;
  while (holeFields.length < count) {
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = `Hole ${holeFields.length + 1}`;
    const label = document.createElement('label');
    const made = document.createElement('input');
    made.type = 'number';
    made.inputMode = 'numeric';
    made.min = '0';
    made.step = '1';
    made.required = true;
    label.append('Made', made);
    fieldset.append(legend, label);
    holeFields.push({ fieldset, made });
    holeGrid.append(fieldset);
  }
  holeFields.forEach(({ fieldset }, index) => {
    const active = index < count;
    fieldset.hidden = !active;
    fieldset.disabled = !active;
  });
}

const openedAt = new Date();
roundDate.max = dateKey(openedAt);
roundDate.value = roundDate.max;
roundTime.value = `${String(openedAt.getHours()).padStart(2, '0')}:${String(openedAt.getMinutes()).padStart(2, '0')}`;
holeCount.max = String(maxHoles);
holeCount.addEventListener('input', updateHoles);
window.addEventListener('focus', () => { roundDate.max = dateKey(new Date()); });

if (editRound && isRound(editRound) && Array.isArray(editRound.holes) && editRound.holes.length >= 1) {
  roundDate.value = editRound.date;
  if (editRound.time !== undefined) roundTime.value = editRound.time;
  holeCount.value = String(editRound.holes.length);
  puttsPerHole.value = String(editRound.holes[0].total);
  if (typeof editRound.distance === 'number') distance.value = String(editRound.distance);
  else distance.value = '20';
  document.querySelector('#scorecard-title').textContent = 'Edit round';
  document.querySelector('h1').textContent = 'Edit round';
  finishButton.textContent = 'Save changes';
}

updateHoles();
if (editRound && Array.isArray(editRound.holes)) {
  editRound.holes.forEach((hole, index) => {
    if (holeFields[index]) holeFields[index].made.value = String(hole.made);
  });
}
finishButton.disabled = false;

scorecard.addEventListener('submit', (event) => {
  event.preventDefault();
  const total = puttsPerHole.valueAsNumber;
  if (!isCount(total)) {
    scorecardStatus.setAttribute('data-error', '');
    scorecardStatus.textContent = 'Enter a nonnegative whole number for total putts per hole.';
    puttsPerHole.focus();
    return;
  }
  const distanceValue = distance.valueAsNumber;
  if (!Number.isFinite(distanceValue) || distanceValue < 0) {
    scorecardStatus.setAttribute('data-error', '');
    scorecardStatus.textContent = 'Enter a nonnegative putt distance in feet.';
    distance.focus();
    return;
  }
  const holes = holeFields.slice(0, holeCount.valueAsNumber).map(({ made }) => ({
    total,
    made: made.valueAsNumber,
  }));
  let round;
  try {
    round = scoreRound(roundDate.value, holes, roundTime.value, distanceValue);
    if (round.date > dateKey(new Date())) throw new Error('The round date must be today or earlier.');
  } catch (error) {
    scorecardStatus.setAttribute('data-error', '');
    scorecardStatus.textContent = error.message;
    return;
  }
  // The dashboard owns storage, so this works even when file URLs have separate storage.
  const { date, time } = round;
  const payload = { date, time, holes, distance: distanceValue };
  if (editIndex !== null) payload.editIndex = editIndex;
  location.href = `index.html#round=${encodeURIComponent(JSON.stringify(payload))}`;
});

function setupRoundDefaultsForm() {
  const form = document.querySelector('#round-defaults-form');
  if (!form) return;
  form.elements.holes.value = String(savedDefaults.holes);
  form.elements.putts.value = String(savedDefaults.putts);
  form.elements.distance.value = String(savedDefaults.distance);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const holes = form.elements.holes.valueAsNumber;
    const putts = form.elements.putts.valueAsNumber;
    const distanceValue = form.elements.distance.valueAsNumber;
    if (!isCount(holes) || holes < 1 || holes > maxHoles || !isCount(putts)
      || !Number.isFinite(distanceValue) || distanceValue < 0) {
      document.querySelector('#defaults-status').textContent = 'Enter valid default holes, putts, and distance.';
      document.querySelector('#defaults-status').setAttribute('data-error', '');
      return;
    }
    try {
      localStorage.setItem(roundDefaultsStorageKey, JSON.stringify({ holes, putts, distance: distanceValue }));
      if (!roundDefaults.has('edit')) {
        holeCount.value = String(holes);
        puttsPerHole.value = String(putts);
        distance.value = String(distanceValue);
        updateHoles();
      }
      document.querySelector('#defaults-status').removeAttribute('data-error');
      document.querySelector('#defaults-status').textContent = 'Round defaults saved.';
    } catch {
      document.querySelector('#defaults-status').setAttribute('data-error', '');
      document.querySelector('#defaults-status').textContent = 'Could not save round defaults.';
    }
  });
}

setupRoundDefaultsForm();

document.querySelectorAll('.settings-menu').forEach((menu) => {
  const summary = menu.querySelector('summary');
  menu.addEventListener('toggle', () => {
    summary.setAttribute('aria-label', menu.open ? 'Close settings' : 'Open settings');
  });
});
