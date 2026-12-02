// Synthetic seed data — clearly fake names, one demo facility, one unit.
// No real resident information anywhere in this app.

import type { DB, Resident, Staff } from "./types";
import { uid } from "./types";

const STAFF_NAMES: Array<[string, "caregiver" | "supervisor"]> = [
  ["Sam Sample", "caregiver"],
  ["Alex Test", "caregiver"],
  ["Maria Demo", "caregiver"],
  ["John Example", "caregiver"],
  ["Priya Practice", "caregiver"],
  ["Lee Trial", "caregiver"],
  ["Ana Mock", "caregiver"],
  ["Chris Placeholder", "caregiver"],
  ["Dana Sample", "caregiver"],
  ["Noor Demo", "caregiver"],
  ["Pat Pilot", "supervisor"],
  ["Robin Trial", "supervisor"],
];

const RESIDENT_NAMES = [
  "Ada Sample",
  "Ben Test",
  "Clara Demo",
  "David Example",
  "Ella Mock",
  "Frank Trial",
  "Grace Sample",
  "Henry Demo",
  "Ivy Example",
  "Jack Test",
  "Karen Mock",
  "Liam Trial",
  "Mona Sample",
  "Noah Demo",
  "Olive Example",
  "Peter Test",
  "Quinn Mock",
  "Rosa Trial",
];

/** Dementia care notes, keyed by resident index (0-based). Plain language only. */
const DEMENTIA_NOTES: Record<number, { triggers: string[]; calms: string[]; routine: string; communication: string }> = {
  0: {
    triggers: ["Busy hallway noise", "Being rushed at meals"],
    calms: ["A quiet room", "Her favourite blanket", "Soft music"],
    routine: "Breakfast at 8, short walk after lunch, quiet time before bed.",
    communication: "One short sentence at a time. Wait for an answer. Smile and use her name.",
  },
  2: {
    triggers: ["New faces", "Loud TV in the lounge"],
    calms: ["Holding a hand", "Looking at family photos together"],
    routine: "Likes the same chair by the window. Tea at 3 pm every day.",
    communication: "Speak slowly and calmly. Do not argue about facts — redirect gently.",
  },
  5: {
    triggers: ["Evening light fading", "Too many people in the room"],
    calms: ["A walk to the garden door", "Humming a familiar song"],
    routine: "Sundowning is common after 5 pm — keep the evening calm and the lights warm.",
    communication: "Short, friendly sentences. Offer choices, one at a time.",
  },
  8: {
    triggers: ["Being woken suddenly", "Cold hands during care"],
    calms: ["Warm hands and a slow pace", "Talking about her garden"],
    routine: "Wake her gently. Personal care works best mid-morning.",
    communication: "Tell her what will happen before you do it. Keep your voice low and warm.",
  },
  11: {
    triggers: ["Crowded dining room", "Changes to the daily order"],
    calms: ["Sitting near the window", "A puzzle or simple sorting task"],
    routine: "Same seat at meals. Same order of activities each day.",
    communication: "Use simple words. Show, don't just tell. Give him time to answer.",
  },
  15: {
    triggers: ["Being left alone in a new room", "Alarms and beeping"],
    calms: ["A familiar caregiver nearby", "A soft toy to hold"],
    routine: "Needs a familiar face at bedtime. Night light stays on.",
    communication: "Introduce yourself every time. Keep sentences short and kind.",
  },
};

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 60 * 60 * 1000).toISOString();
}
function hoursFromNow(h: number): string {
  return new Date(Date.now() + h * 60 * 60 * 1000).toISOString();
}

export function buildSeed(): DB {
  const staff: Staff[] = STAFF_NAMES.map(([name, role], i) => ({
    id: `staff-${i + 1}`,
    name,
    role,
  }));
  const residents: Resident[] = RESIDENT_NAMES.map((name, i) => ({
    id: `res-${i + 1}`,
    name,
    room: `${101 + i}`,
    unitId: "unit-a",
    ...(DEMENTIA_NOTES[i] ? { dementia: DEMENTIA_NOTES[i] } : {}),
  }));

  // Seeded observations from the previous (evening) shift — two dementia-flagged.
  const observations: DB["observations"] = [
    {
      id: "obs-seed-1",
      residentId: "res-6",
      staffId: "staff-3",
      category: "Behaviour",
      text: "Restless after 5 pm, paced the hallway twice. Settled after a walk to the garden door and a song.",
      dementiaFlags: ["Sundowning / agitation", "Wandering"],
      dementiaRelated: true,
      priorityFlags: [],
      createdAt: hoursAgo(9),
      shiftId: "evening",
    },
    {
      id: "obs-seed-2",
      residentId: "res-1",
      staffId: "staff-3",
      category: "Nutrition",
      text: "Ate about half of lunch. Drank one full glass of water.",
      dementiaFlags: [],
      dementiaRelated: false,
      priorityFlags: [],
      createdAt: hoursAgo(10),
      shiftId: "evening",
    },
    {
      id: "obs-seed-3",
      residentId: "res-3",
      staffId: "staff-5",
      category: "Sleep",
      text: "Woke at 2 am and was unsure where she was. Sat with her until she fell back asleep.",
      dementiaFlags: ["Confusion / disorientation", "Sleep disturbance"],
      dementiaRelated: true,
      priorityFlags: [],
      createdAt: hoursAgo(8),
      shiftId: "night",
    },
    {
      id: "obs-seed-4",
      residentId: "res-9",
      staffId: "staff-5",
      category: "Mobility",
      text: "Walked to the lounge with the walker, no help needed. Seemed steady.",
      dementiaFlags: [],
      dementiaRelated: false,
      priorityFlags: [],
      createdAt: hoursAgo(7),
      shiftId: "night",
    },
    {
      id: "obs-seed-5",
      residentId: "res-12",
      staffId: "staff-2",
      category: "Personal care",
      text: "Refused a shower this morning. Agreed to a wash at the sink instead.",
      dementiaFlags: ["Refusal of care"],
      dementiaRelated: true,
      priorityFlags: [],
      createdAt: hoursAgo(3),
      shiftId: "day",
    },
  ];

  const tasks: DB["tasks"] = [
    {
      id: "task-seed-1",
      residentId: "res-6",
      title: "Keep the evening calm — warm lights, quiet lounge after 5 pm",
      ownerId: "staff-1",
      dueAt: hoursFromNow(4),
      status: "open",
      escalated: false,
      createdBy: "staff-3",
      createdAt: hoursAgo(9),
      originShiftId: "evening",
      history: [
        { id: uid("tev"), at: hoursAgo(9), actorId: "staff-3", action: "Created", detail: "Keep the evening calm — warm lights, quiet lounge after 5 pm — created." },
        // Carried by the seeded evening handover (ho-seed-1) into the Night shift.
        { id: uid("tev"), at: hoursAgo(6), actorId: "staff-3", action: "Carried forward", detail: "Carried forward from the Evening shift handover — still open for the Night shift.", shiftId: "night" },
      ],
    },
    {
      id: "task-seed-2",
      residentId: "res-1",
      title: "Offer water every hour — only half a lunch eaten",
      ownerId: "staff-2",
      dueAt: hoursFromNow(1),
      status: "open",
      escalated: false,
      createdBy: "staff-3",
      createdAt: hoursAgo(10),
      originShiftId: "evening",
      history: [
        { id: uid("tev"), at: hoursAgo(10), actorId: "staff-3", action: "Created", detail: "Offer water every hour — only half a lunch eaten — created." },
        { id: uid("tev"), at: hoursAgo(6), actorId: "staff-3", action: "Carried forward", detail: "Carried forward from the Evening shift handover — still open for the Night shift.", shiftId: "night" },
      ],
    },
    {
      id: "task-seed-3",
      residentId: "res-3",
      title: "Check on her twice during the night — woke confused at 2 am",
      ownerId: "staff-5",
      dueAt: hoursAgo(1), // overdue on purpose, for the supervisor view
      status: "open",
      escalated: true,
      createdBy: "staff-5",
      createdAt: hoursAgo(8),
      originShiftId: "night",
      history: [
        { id: uid("tev"), at: hoursAgo(8), actorId: "staff-5", action: "Created", detail: "Check on her twice during the night — woke confused at 2 am — created." },
        { id: uid("tev"), at: hoursAgo(8), actorId: "staff-5", action: "Escalated", detail: "Check on her twice during the night — woke confused at 2 am — escalated." },
      ],
    },
    {
      id: "task-seed-4",
      residentId: "res-12",
      title: "Try a shower again tomorrow morning, mid-morning works best",
      ownerId: "staff-1",
      dueAt: hoursFromNow(20),
      status: "open",
      escalated: false,
      createdBy: "staff-2",
      createdAt: hoursAgo(3),
      originShiftId: "day",
      history: [
        { id: uid("tev"), at: hoursAgo(3), actorId: "staff-2", action: "Created", detail: "Try a shower again tomorrow morning, mid-morning works best — created." },
      ],
    },
    {
      id: "task-seed-5",
      residentId: "res-9",
      title: "Walk to the lounge with the walker after lunch",
      ownerId: "staff-4",
      dueAt: hoursFromNow(2),
      status: "done",
      escalated: false,
      createdBy: "staff-5",
      createdAt: hoursAgo(7),
      completedAt: hoursAgo(2),
      originShiftId: "night",
      history: [
        { id: uid("tev"), at: hoursAgo(7), actorId: "staff-5", action: "Created", detail: "Walk to the lounge with the walker after lunch — created." },
        { id: uid("tev"), at: hoursAgo(2), actorId: "staff-4", action: "Completed", detail: "Walk to the lounge with the walker after lunch — marked done." },
      ],
      completedNote: "Walked to the lounge after lunch, steady the whole way.",
    },
  ];

  const handovers: DB["handovers"] = [
    {
      id: "ho-seed-1",
      shiftId: "evening",
      outgoingStaffId: "staff-3",
      createdAt: hoursAgo(6),
      observationIds: ["obs-seed-1", "obs-seed-2"],
      taskIds: ["task-seed-1", "task-seed-2"],
      // Not yet acknowledged — the incoming shift reviews it on the Incoming screen.
    },
  ];

  const audit: DB["audit"] = [
    { id: uid("audit"), at: hoursAgo(10), actorId: "staff-3", action: "Recorded observation", detail: "Nutrition note for Ada Sample (Room 101)." },
    { id: uid("audit"), at: hoursAgo(9), actorId: "staff-3", action: "Recorded observation", detail: "Behaviour note for Frank Trial (Room 106) — dementia-related." },
    { id: uid("audit"), at: hoursAgo(9), actorId: "staff-3", action: "Created task", detail: "Evening calm plan for Frank Trial (Room 106)." },
    { id: uid("audit"), at: hoursAgo(8), actorId: "staff-5", action: "Escalated task", detail: "Night check for Clara Demo (Room 103) escalated." },
    { id: uid("audit"), at: hoursAgo(6), actorId: "staff-3", action: "Confirmed handover", detail: "Evening shift handover created — 2 observations, 2 open tasks." },
  ];

  return {
    version: 1,
    facility: { id: "fac-1", name: "Maple Grove Care Home (Demo)" },
    unit: { id: "unit-a", name: "Unit A — Maple Wing" },
    staff,
    residents,
    shifts: [
      { id: "day", name: "Day", hours: "7:00 am – 3:00 pm" },
      { id: "evening", name: "Evening", hours: "3:00 pm – 11:00 pm" },
      { id: "night", name: "Night", hours: "11:00 pm – 7:00 am" },
    ],
    observations,
    tasks,
    handovers,
    audit,
    session: null,
  };
}
