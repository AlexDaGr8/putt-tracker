'use strict';

const maxHoles = 18;

function dateKey(date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function isRoundTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function isRoundDistance(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isRound(round) {
  if (!round || typeof round.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(round.date)) return false;
  const date = new Date(`${round.date}T12:00:00`);
  return dateKey(date) === round.date && isCount(round.total)
    && isCount(round.made) && round.made <= round.total
    && (round.time === undefined || isRoundTime(round.time))
    && isRoundDistance(round.distance);
}

function scoreRound(date, holes, time, distance) {
  if (!Array.isArray(holes) || holes.length < 1 || holes.length > maxHoles) {
    throw new Error('Choose between 1 and 18 holes.');
  }
  let total = 0;
  let made = 0;
  for (const [index, hole] of holes.entries()) {
    if (!hole || !isCount(hole.total) || !isCount(hole.made) || hole.made > hole.total) {
      throw new Error(`Hole ${index + 1}: Enter whole, nonnegative counts. Made cannot exceed total putts.`);
    }
    total += hole.total;
    made += hole.made;
  }
  const round = { date, total, made, holes };
  if (time !== undefined) {
    if (!isRoundTime(time)) throw new Error('Enter a valid round time.');
    round.time = time;
  }
  if (distance !== undefined) {
    if (!isRoundDistance(distance)) throw new Error('Enter a valid nonnegative putt distance in feet.');
    round.distance = distance;
  }
  if (!isRound(round)) {
    throw new Error('Enter a valid date and keep your round totals within the supported range.');
  }
  return round;
}
