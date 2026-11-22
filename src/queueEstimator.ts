import type { Appointment } from "./booking";
import { sessionStart } from "./booking";

export interface QueueEstimate {
  badge: string; // e.g. "10 mins till your appointment", "Tomorrow at ~8:40 PM", "1 min or less"
  estimatedTurnTime: Date; // exact computed turn timestamp
  estimatedTurnText: string; // e.g. "Estimated Turn: ~8:40 PM"
  note: string; // e.g. "Leave home by 8:15 PM · Save ~2h waiting"
  mobileHeader: string; // e.g. "10 mins till your appointment" or "Tomorrow at ~8:40 PM"
  mobileChip: string; // e.g. "Est. turn ~8:40 PM" or "~10 mins till turn"
  departureText: string; // e.g. "Leave home around 8:15 PM to arrive right on time."
  queueAheadText: string; // e.g. "18 patients ahead of you"
  paceMin: number; // e.g. 9
  isNow: boolean; // true if token is now being served / 1 min or less
  isUpcoming: boolean;
  status: "now" | "today-soon" | "today-later" | "future" | "completed" | "cancelled";
}

const specialtyPacing: Record<string, number> = {
  "Cardiology": 12,
  "Neurology": 12,
  "Psychiatry": 15,
  "Orthopedics": 10,
  "Gynecology": 11,
  "General Medicine": 8,
  "Pediatrics": 8,
  "Dermatology": 8,
  "ENT": 9,
  "Ophthalmology": 8,
};

const formatTime = (d: Date): string =>
  d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

const formatDayShort = (dateStr: string): string => {
  const parts = dateStr.split("-").map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};

export const computeQueueEstimate = (
  a: Pick<Appointment, "date" | "session" | "token" | "status" | "visit" | "startsAt" | "specialty" | "doctorName">,
  doctorCapacity = 20,
  now = new Date()
): QueueEstimate => {
  // Pacing calculation based on capacity and medical specialty
  const basePace = doctorCapacity > 0 ? Math.max(6, Math.min(20, Math.round(180 / doctorCapacity))) : 9;
  const specPace = specialtyPacing[a.specialty];
  const paceMin = specPace ? Math.round((basePace + specPace) / 2) : basePace;

  const sessStart = sessionStart(a.date, a.session);
  const sessEnd = new Date(sessStart.getTime() + 180 * 60 * 1000);

  // Turn time relative to session start
  const tokenOffsetMin = Math.max(0, a.token - 1) * paceMin;
  const estTurnTime = new Date(sessStart.getTime() + tokenOffsetMin * 60 * 1000);

  // Compare dates
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const apptDateMidnight = new Date(a.date + "T00:00:00");
  const todayMidnight = new Date(todayStr + "T00:00:00");
  const daysDiff = Math.round((apptDateMidnight.getTime() - todayMidnight.getTime()) / (24 * 3600 * 1000));

  // Cancelled state
  if (a.status === "cancelled") {
    return {
      badge: "Cancelled",
      estimatedTurnTime: estTurnTime,
      estimatedTurnText: "Booking Cancelled",
      note: "This token was cancelled",
      mobileHeader: "Appointment Cancelled",
      mobileChip: "Cancelled",
      departureText: "Token is no longer active.",
      queueAheadText: "Cancelled",
      paceMin,
      isNow: false,
      isUpcoming: false,
      status: "cancelled",
    };
  }

  // Completed or in the past
  if (a.visit === "done" || daysDiff < 0 || (daysDiff === 0 && now.getTime() > sessEnd.getTime() + 45 * 60 * 1000)) {
    return {
      badge: "Visit Completed",
      estimatedTurnTime: estTurnTime,
      estimatedTurnText: "Consultation Completed",
      note: "Visit recorded in history",
      mobileHeader: "Consultation Completed",
      mobileChip: "Completed",
      departureText: "Visit successfully concluded.",
      queueAheadText: "Consultation finished",
      paceMin,
      isNow: false,
      isUpcoming: false,
      status: "completed",
    };
  }

  // Future appointment (tomorrow or later)
  if (daysDiff >= 1) {
    const isTomorrow = daysDiff === 1;
    const timeFormatted = formatTime(estTurnTime);
    const dayLabel = isTomorrow ? "Tomorrow" : formatDayShort(a.date);
    const ahead = Math.max(0, a.token - 1);
    const departureTime = new Date(estTurnTime.getTime() - 25 * 60 * 1000);
    const arrivalTime = new Date(estTurnTime.getTime() - 15 * 60 * 1000);
    const savedMins = Math.max(0, Math.round(tokenOffsetMin - 15));

    return {
      badge: `${dayLabel} ~${timeFormatted}`,
      estimatedTurnTime: estTurnTime,
      estimatedTurnText: `Estimated Turn: ~${timeFormatted}`,
      note: `Token #${a.token} · Leave ~${formatTime(departureTime)}`,
      mobileHeader: `${dayLabel} at ~${timeFormatted}`,
      mobileChip: `${dayLabel} ~${timeFormatted}`,
      departureText: `Recommended arrival by ${formatTime(arrivalTime)}. ${savedMins > 10 ? `Saves ~${savedMins} mins waiting at clinic!` : "Arrive smoothly on time."}`,
      queueAheadText: ahead === 0 ? "First in line for session" : `${ahead} patient${ahead === 1 ? "" : "s"} ahead of you`,
      paceMin,
      isNow: false,
      isUpcoming: true,
      status: "future",
    };
  }

  // TODAY: Before session starts
  if (now.getTime() < sessStart.getTime()) {
    const diffMs = sessStart.getTime() - now.getTime();
    const diffMins = Math.round(diffMs / 60000);
    const timeFormatted = formatTime(estTurnTime);
    const ahead = Math.max(0, a.token - 1);
    const departureTime = new Date(estTurnTime.getTime() - 25 * 60 * 1000);

    const badgeStr =
      diffMins > 90
        ? `In ~${Math.round(diffMins / 60)}h · Est. ${timeFormatted}`
        : `Starts in ${diffMins}m · ~${timeFormatted}`;

    return {
      badge: badgeStr,
      estimatedTurnTime: estTurnTime,
      estimatedTurnText: `Estimated Turn: ~${timeFormatted}`,
      note: `Starts in ${Math.round(diffMins / 60)}h · Leave by ${formatTime(departureTime)}`,
      mobileHeader: `Starts in ${diffMins > 60 ? `~${Math.round(diffMins / 60)} hours` : `${diffMins} minutes`}`,
      mobileChip: `Today ~${timeFormatted}`,
      departureText: `Session starts at ${formatTime(sessStart)}. Head out around ${formatTime(departureTime)} to eliminate lobby waiting.`,
      queueAheadText: ahead === 0 ? "First in line for session" : `${ahead} patient${ahead === 1 ? "" : "s"} ahead of you`,
      paceMin,
      isNow: false,
      isUpcoming: true,
      status: "today-later",
    };
  }

  // TODAY: Session is actively in progress
  const elapsedMin = Math.round((now.getTime() - sessStart.getTime()) / 60000);
  const treatedEstimate = Math.min(a.token - 1, Math.floor(elapsedMin / paceMin));
  const patientsAhead = Math.max(0, (a.token - 1) - treatedEstimate);
  const minsRemaining = patientsAhead * paceMin;
  const activeTurnTime = new Date(now.getTime() + minsRemaining * 60 * 1000);

  // 1. First in line or immediate turn
  if (patientsAhead === 0 || a.token === 1 || minsRemaining <= 2) {
    return {
      badge: "1 min or less · Your turn now!",
      estimatedTurnTime: now,
      estimatedTurnText: "Now Calling · Enter Doctor's Room",
      note: "Doctor is ready · Token #" + a.token,
      mobileHeader: "1 min or less · Your turn now!",
      mobileChip: "1 min or less · Your turn now!",
      departureText: "You are first in line! Please proceed to the doctor consultation room now.",
      queueAheadText: "0 patients ahead · You are next in line",
      paceMin,
      isNow: true,
      isUpcoming: true,
      status: "now",
    };
  }

  // 2. ~10 to 15 mins remaining
  if (minsRemaining <= 15) {
    return {
      badge: `~10 mins till your appointment`,
      estimatedTurnTime: activeTurnTime,
      estimatedTurnText: `Estimated Turn: ~${formatTime(activeTurnTime)}`,
      note: `Almost your turn · Token #${a.token}`,
      mobileHeader: `~10 mins till your appointment`,
      mobileChip: `~10 mins till turn`,
      departureText: `Almost your turn! Be present right at doctor's chamber reception.`,
      queueAheadText: `${patientsAhead} patient${patientsAhead === 1 ? "" : "s"} ahead of you`,
      paceMin,
      isNow: false,
      isUpcoming: true,
      status: "today-soon",
    };
  }

  // 3. 20 to 45 mins remaining
  if (minsRemaining <= 45) {
    const roundedMins = Math.round(minsRemaining / 5) * 5;
    return {
      badge: `~${roundedMins} mins till your appointment`,
      estimatedTurnTime: activeTurnTime,
      estimatedTurnText: `Estimated Turn: ~${formatTime(activeTurnTime)}`,
      note: `Leave home now · Token #${a.token}`,
      mobileHeader: `~${roundedMins} mins till your appointment`,
      mobileChip: `~${roundedMins}m till turn`,
      departureText: `Leave home now to arrive comfortably before your turn.`,
      queueAheadText: `${patientsAhead} patients ahead of you`,
      paceMin,
      isNow: false,
      isUpcoming: true,
      status: "today-soon",
    };
  }

  // 4. > 45 mins remaining (e.g. ~1 hour, ~2 hours)
  const hoursLeft = Math.round(minsRemaining / 60);
  const hourBadge = hoursLeft <= 1 ? "1 hour till your appointment" : `${hoursLeft} hours till your appointment`;
  const leaveInMin = Math.max(0, minsRemaining - 25);

  return {
    badge: `~${hourBadge}`,
    estimatedTurnTime: activeTurnTime,
    estimatedTurnText: `Estimated Turn: ~${formatTime(activeTurnTime)}`,
    note: leaveInMin > 0 ? `Leave in ~${leaveInMin} mins` : "Head to clinic soon",
    mobileHeader: `~${hourBadge}`,
    mobileChip: `~${hoursLeft}h till turn`,
    departureText: `Optimal departure: leave in ~${leaveInMin} mins to avoid unnecessary clinic waiting.`,
    queueAheadText: `${patientsAhead} patients ahead of you`,
    paceMin,
    isNow: false,
    isUpcoming: true,
    status: "today-later",
  };
};
