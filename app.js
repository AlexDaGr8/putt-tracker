'use strict';

const storageKey = 'putt-tracker-rounds';
const goalStorageKey = 'putt-tracker-daily-goal';
const roundDefaultsStorageKey = 'putt-tracker-round-defaults';
const startRound = document.querySelector('#start-round');
const roundHistory = document.querySelector('#history');
const empty = document.querySelector('#empty');
const statusElem = document.querySelector('#status');
const goalForm = document.querySelector('#goal-form');
const goalInput = goalForm.elements.namedItem('target');
const goalSummary = document.querySelector('#goal-summary');
const goalProgress = document.querySelector('#goal-progress');
const goalStatus = document.querySelector('#goal-status');
const calendarMonth = document.querySelector('#calendar-month');
const calendarSummary = document.querySelector('#calendar-summary');
const calendarDays = document.querySelector('#calendar-days');
const nextMonth = document.querySelector('#next-month');
const numberFormat = new Intl.NumberFormat();
const percentFormat = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
let rounds = [];
let roundsAvailable = true;
let goals = [];
let goalsAvailable = true;
let viewedMonth = null;
let nextDayTimer;
let statusTimer;

function loadRound(round) {
  if (round && !Object.hasOwn(round, 'total') && isCount(round.made) && isCount(round.missed)) {
    round = { date: round.date, total: round.made + round.missed, made: round.made };
  }
  if (round && round.distance === undefined) round = { ...round, distance: 20 };
  if (!isRound(round)) throw new Error('Invalid saved round');
  if (Object.hasOwn(round, 'holes')) {
    const scored = scoreRound(round.date, round.holes, round.time, round.distance);
    if (scored.total !== round.total || scored.made !== round.made) throw new Error('Invalid saved scorecard totals');
  }
  return round;
}

function showStatus(message, isError = false, element = statusElem, duration = 0) {
  if (element === statusElem) clearTimeout(statusTimer);
  element.toggleAttribute('data-error', isError);
  element.textContent = message;
  if (duration > 0) {
    statusTimer = setTimeout(() => showStatus('', isError, element), duration);
  }
}

function updateRoundDefaults() {
  const url = new URL('round.html', location.href);
  const defaults = loadRoundDefaults();
  url.searchParams.set('holes', String(defaults.holes));
  url.searchParams.set('putts', String(defaults.putts));
  url.searchParams.set('distance', String(defaults.distance));
  startRound.href = url.href;
}

function formatMadePercent(made, total) {
  return Number(total) === 0 ? 'N/A' : percentFormat.format(Number(made) / Number(total));
}

function goalFor(date) {
  return goals.findLast((entry) => entry.date <= date)?.target ?? null;
}

function renderGoal(made, dailyGoal) {
  goalProgress.hidden = dailyGoal === null || !roundsAvailable || !goalsAvailable;
  let summary = 'Set a target to start tracking your progress.';
  if (!roundsAvailable || !goalsAvailable) {
    summary = 'Goal progress is unavailable because saved data could not be loaded.';
  } else if (dailyGoal !== null) {
    const reached = made >= BigInt(dailyGoal);
    goalProgress.max = dailyGoal;
    goalProgress.value = reached ? dailyGoal : Number(made);
    summary = `${numberFormat.format(made)} of ${numberFormat.format(dailyGoal)} putts made today.`;
    if (reached) summary += ' Goal reached!';
  }
  if (goalSummary.textContent !== summary) goalSummary.textContent = summary;
}

function mondayOf(date) {
  const monday = new Date(date);
  monday.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return monday;
}

function calendarCell(row, className) {
  const cell = document.createElement('td');
  if (className) cell.className = className;
  row.append(cell);
  return cell;
}

function renderCalendar(now = new Date()) {
  const today = dateKey(now);
  const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1, 12);
  const month = viewedMonth ?? currentMonth;
  const afterMonth = new Date(month.getFullYear(), month.getMonth() + 1, 1, 12);
  const firstDay = dateKey(month);
  const afterLastDay = dateKey(afterMonth);
  calendarMonth.textContent = monthFormat.format(month);
  nextMonth.disabled = month >= currentMonth;

  const byDay = new Map();
  for (const round of rounds) {
    if (round.date > today) continue;
    const totals = byDay.get(round.date) ?? { made: 0n, total: 0n };
    totals.made += BigInt(round.made);
    totals.total += BigInt(round.total);
    byDay.set(round.date, totals);
  }
  renderGoal(byDay.get(today)?.made ?? 0n, goalFor(today));

  const rows = [];
  let daysMet = 0;
  for (const day = mondayOf(month); day < afterMonth;) {
    const row = document.createElement('tr');
    let weekMade = 0n;
    let weekTotal = 0n;
    let weekStarted = false;
    for (let offset = 0; offset < 7; offset++, day.setDate(day.getDate() + 1)) {
      const key = dateKey(day);
      const inMonth = key >= firstDay && key < afterLastDay;
      const made = byDay.get(key)?.made ?? 0n;
      weekMade += made;
      weekTotal += byDay.get(key)?.total ?? 0n;
      weekStarted ||= key <= today;
      const cell = calendarCell(row, inMonth ? '' : 'outside-month');
      const date = document.createElement('time');
      date.dateTime = key;
      date.textContent = numberFormat.format(day.getDate());
      if (key === today) date.setAttribute('aria-current', 'date');
      cell.append(date);

      if (key > today || !roundsAvailable || !goalsAvailable) continue;
      const target = goalFor(key);
      const marker = document.createElement('span');
      let description = 'No goal recorded';
      if (target === null) {
        marker.textContent = '\u2013';
      } else {
        const goal = BigInt(target);
        const progress = made * 100n / goal;
        const met = made >= goal;
        const exceeded = made > goal;
        if (met && inMonth) daysMet++;
        cell.classList.add(exceeded ? 'goal-exceeded' : met ? 'goal-met' : progress >= 75n ? 'goal-close' :
          progress >= 50n ? 'goal-halfway' : 'goal-below-half');
        const percent = `${numberFormat.format(progress)}%`;
        marker.textContent = exceeded ? `+${numberFormat.format(made - goal)}` : met ? '\u2713' : percent;
        const result = exceeded ? 'Goal exceeded' : met ? 'Goal met' : 'Goal not met';
        description = `${result}: ${numberFormat.format(made)} of ${numberFormat.format(target)} made (${percent})`;
      }
      marker.setAttribute('aria-hidden', 'true');
      date.setAttribute('aria-label', `${dateFormat.format(day)}. ${description}.`);
      cell.title = description;
      cell.append(marker);
    }

    const week = calendarCell(row, 'week-total');
    if (roundsAvailable && weekStarted) {
      const made = document.createElement('span');
      made.textContent = `${numberFormat.format(weekMade)} made`;
      const percent = document.createElement('span');
      percent.textContent = formatMadePercent(weekMade, weekTotal);
      week.append(made, percent);
    } else {
      week.textContent = '\u2013';
    }
    rows.push(row);
  }
  calendarDays.replaceChildren(...rows);
  calendarSummary.textContent = roundsAvailable && goalsAvailable
    ? `Goal met on ${numberFormat.format(daysMet)} ${daysMet === 1 ? 'day' : 'days'} this month.`
    : 'Goal history is unavailable because saved data could not be loaded.';
}

function moveCalendarMonth(offset) {
  const now = new Date();
  const month = viewedMonth ?? now;
  const next = new Date(month.getFullYear(), month.getMonth() + offset, 1, 12);
  if (dateKey(next).slice(0, 7) > dateKey(now).slice(0, 7)) return;
  viewedMonth = dateKey(next).slice(0, 7) === dateKey(now).slice(0, 7) ? null : next;
  renderCalendar(now);
}

function refreshForToday() {
  const now = new Date();
  const nextDay = new Date(now);
  nextDay.setHours(24, 0, 0, 0);
  renderCalendar(now);
  clearTimeout(nextDayTimer);
  nextDayTimer = setTimeout(refreshForToday, nextDay - now);
}

function roundDateTime(round) {
  return round.time === undefined ? round.date : `${round.date}T${round.time}`;
}

function renderHistory() {
  const newestFirst = rounds.map((round, index) => ({ round, index }))
    .sort((a, b) => roundDateTime(b.round).localeCompare(roundDateTime(a.round)) || b.index - a.index);
  roundHistory.replaceChildren(...newestFirst.map(({ round, index }) => {
    const item = document.createElement('li');
    const details = document.createElement('div');
    const date = document.createElement('time');
    date.dateTime = roundDateTime(round);
    date.textContent = dateFormat.format(new Date(`${round.date}T12:00:00`));
    if (round.time !== undefined) {
      date.textContent += `, ${timeFormat.format(new Date(`2000-01-01T${round.time}:00Z`))}`;
    }
    const counts = document.createElement('p');
    counts.textContent = `${numberFormat.format(round.made)} made (${formatMadePercent(round.made, round.total)})`;
    if (typeof round.distance === 'number') {

      counts.textContent += ` from ${numberFormat.format(round.distance)} ft`;
    }
    details.append(date, counts);
    if (round.holes) {
      const scorecard = document.createElement('details');
      const summary = document.createElement('summary');
      const scores = document.createElement('ol');
      summary.textContent = `${round.holes.length}-hole scorecard`;
      for (const hole of round.holes) {
        const score = document.createElement('li');
        score.textContent = `${numberFormat.format(hole.made)} made / ${numberFormat.format(hole.total)} total putts`;
        scores.append(score);
      }
      scorecard.append(summary, scores);
      details.append(scorecard);
    }

    const actions = document.createElement('div');
    actions.className = 'history-actions';

    const edit = document.createElement('a');
    edit.className = 'button-link';
    edit.textContent = 'Edit';
    edit.setAttribute('aria-label', `Edit round on ${date.textContent}: ${counts.textContent}`);
    const editableRound = round.holes
      ? round
      : { ...round, holes: [{ total: round.total, made: round.made }] };
    const url = new URL('round.html', location.href);
    url.searchParams.set('edit', String(index));
    url.searchParams.set('round', JSON.stringify(editableRound));
    edit.href = url.href;

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove round on ${date.textContent}: ${counts.textContent}`);
    remove.addEventListener('click', () => {
      if (!confirm(`Remove the round on ${date.textContent} (${counts.textContent})?`)) return;
      if (saveRounds(rounds.filter((_, roundIndex) => roundIndex !== index))) {
        renderHistory();
        renderCalendar();
        startRound.focus();
        showStatus('Round removed.');
      }
    });
    actions.append(edit, remove);
    item.append(details, actions);
    return item;
  }));
  empty.hidden = rounds.length > 0;
}

function saveRounds(nextRounds) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(nextRounds));
  } catch (error) {
    console.error('Could not save rounds:', error);
    showStatus('Could not save changes. Check that browser storage is available and try again.', true);
    return false;
  }
  rounds = nextRounds;
  updateRoundDefaults();
  return true;
}

function saveFinishedRound() {
  const prefix = '#round=';
  if (!location.hash.startsWith(prefix) || !roundsAvailable) return;
  let round;
  let scorecard;
  try {
    scorecard = JSON.parse(decodeURIComponent(location.hash.slice(prefix.length)));
    round = scoreRound(scorecard.date, scorecard.holes, scorecard.time, scorecard.distance);
    if (round.date > dateKey(new Date())) throw new Error('The round date must be today or earlier');
  } catch (error) {
    console.error('Could not read completed scorecard:', error);
    showStatus('Could not read the completed scorecard. Return to the round page and try again.', true);
    return;
  }
  const editIndex = Number.isSafeInteger(scorecard.editIndex) ? scorecard.editIndex : null;
  const isEdit = editIndex !== null && editIndex >= 0 && editIndex < rounds.length;
  let saved;
  if (isEdit) {
    const nextRounds = [...rounds];
    nextRounds[editIndex] = round;
    saved = saveRounds(nextRounds);
  } else {
    saved = saveRounds([...rounds, round]);
  }
  if (saved) {
    window.history.replaceState(null, '', location.href.split('#')[0]);
    showStatus(isEdit ? 'Round updated.' : 'Round saved.', false, statusElem, 2000);
  }
}

goalForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const target = goalInput.valueAsNumber;
  if (!isCount(target) || target === 0) {
    showStatus('Enter a positive whole number for your daily goal.', true, goalStatus, 2000);
    return;
  }
  const date = dateKey(new Date());
  const nextGoals = [...goals.filter((entry) => entry.date !== date), { date, target }]
    .sort((a, b) => a.date.localeCompare(b.date));
  try {
    localStorage.setItem(goalStorageKey, JSON.stringify(nextGoals));
  } catch (error) {
    console.error('Could not save daily goal:', error);
    showStatus('Could not save your goal. Check that browser storage is available and try again.', true, goalStatus, 2000);
    return;
  }
  goals = nextGoals;
  refreshForToday();
  showStatus('Daily goal saved.', false, goalStatus, 2000);
});

function loadRoundDefaults() {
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

function setupRoundDefaults() {
  const form = document.querySelector('#round-defaults-form');
  if (!form) return;
  const defaults = loadRoundDefaults();
  form.elements.holes.value = String(defaults.holes);
  form.elements.putts.value = String(defaults.putts);
  form.elements.distance.value = String(defaults.distance);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const holes = form.elements.holes.valueAsNumber;
    const putts = form.elements.putts.valueAsNumber;
    const distance = form.elements.distance.valueAsNumber;
    if (!isCount(holes) || holes < 1 || holes > maxHoles || !isCount(putts) ||
      !Number.isFinite(distance) || distance < 0) {
      showStatus('Enter valid default holes, putts, and distance.', true, document.querySelector('#defaults-status'));
      return;
    }
    try {
      localStorage.setItem(roundDefaultsStorageKey, JSON.stringify({ holes, putts, distance }));
      updateRoundDefaults();
      showStatus('Round defaults saved.', false, document.querySelector('#defaults-status'));
    } catch (error) {
      showStatus('Could not save round defaults.', true, document.querySelector('#defaults-status'));
    }
  });
}

setupRoundDefaults();

try {
  const saved = localStorage.getItem(storageKey);
  if (saved !== null) {
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error('Invalid saved rounds');
    rounds = parsed.map(loadRound);
  }
} catch (error) {
  console.error('Could not load rounds:', error);
  showStatus('Could not load saved rounds. Saving is disabled to protect your existing data.', true);
  empty.textContent = 'Round history is unavailable.';
  roundsAvailable = false;
}
saveFinishedRound();
updateRoundDefaults();
if (roundsAvailable) renderHistory();

try {
  const savedGoal = localStorage.getItem(goalStorageKey);
  if (savedGoal !== null) {
    const parsed = JSON.parse(savedGoal);
    const today = dateKey(new Date());
    if (isCount(parsed) && parsed > 0) {
      goals = [{ date: today, target: parsed }];
      try {
        localStorage.setItem(goalStorageKey, JSON.stringify(goals));
      } catch (error) {
        console.error('Could not start daily goal history:', error);
        showStatus('Your current goal loaded, but its history could not be saved. Try saving your goal again.', true, goalStatus);
      }
    } else {
      if (!Array.isArray(parsed) || !parsed.every((entry, index) => {
        if (!entry || typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) return false;
        return dateKey(new Date(`${entry.date}T12:00:00`)) === entry.date
          && isCount(entry.target) && entry.target > 0
          && (index === 0 || parsed[index - 1].date < entry.date);
      })) throw new Error('Invalid saved goal history');
      goals = parsed;
    }
    const target = goalFor(today);
    if (target !== null) goalInput.value = String(target);
  }
} catch (error) {
  console.error('Could not load daily goal:', error);
  goalsAvailable = false;
  goalForm.querySelector('button').disabled = true;
  showStatus('Could not load your saved goal history. Saving is disabled to protect it.', true, goalStatus);
}
document.querySelector('#previous-month').addEventListener('click', () => moveCalendarMonth(-1));
nextMonth.addEventListener('click', () => moveCalendarMonth(1));
refreshForToday();
window.addEventListener('focus', refreshForToday);
document.querySelectorAll('.settings-menu').forEach((menu) => {
  const summary = menu.querySelector('summary');
  menu.addEventListener('toggle', () => {
    summary.setAttribute('aria-label', menu.open ? 'Close settings' : 'Open settings');
  });
});
