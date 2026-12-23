import type { Rng } from '../core/rng';
import { sgTime, TZ } from './time';

/**
 * The rest of the intern's inbox: everything that isn't the run's approval chain.
 * It is the intern's first day, so it holds what a new joiner really gets: all-staff
 * notices, the mailing lists they were added to, and onboarding nags. Each run shows
 * a random subset of the pool below (see pickInbox), newest first.
 *
 * **Double asterisks** make text bold. Bold words are clues: typed as a seed, they do
 * something secret (run/secrets.ts).
 * What follows a line of -- is a footer added by the mailing list, in small grey text.
 *
 * Times are minutes before now, so the inbox reads right whenever you play.
 */

/** One email in a filler thread, `ago` minutes before now. */
interface FillerEmail {
  from: string;
  role: string;
  ago: number;
  body: string;
}

export interface FillerThread {
  subject: string;
  /** Oldest first, like the run's chain. */
  emails: FillerEmail[];
  unread: boolean;
  /** Shown in every run. */
  always?: boolean;
}

const H = 60;
const D = 24 * H;

function m(from: string, role: string, ago: number, body: string): FillerEmail {
  return { from, role, ago, body };
}

/** The whole pool. `name` is the player's, for the emails that greet the new intern. */
export function fillerPool(name: string): FillerThread[] {
  return [
    // ── The intern's first day ──────────────────────────────────────────────
    {
      always: true,
      subject: `Please welcome ${name} to Operations!`,
      unread: true,
      emails: [
        m(
          'HR Onboarding',
          'Human Resources',
          25,
          `Hi all,\n\nPlease join us in welcoming ${name}, who joins Operations today as an intern. Do say hi when you see them around the office!\n\nRegards,\nHR Onboarding`,
        ),
      ],
    },

    // ── Everyday office noise ───────────────────────────────────────────────
    {
      subject: 'RE: RE: RE: Who took the HDMI cable from Meeting Room 3?',
      unread: true,
      emails: [
        m('Jasmine Teo', 'Executive Assistant', 95, 'Hi all,\n\nThe HDMI cable in Meeting Room 3 is missing again. Kindly return it after use. Whoever has it, please revert.\n\nThanks!'),
        m('Kelvin Ng', 'Sales', 92, 'Not me. I use the USB-C one.'),
        m('Farhan Ismail', 'IT Support', 84, 'Hi all,\n\nIT has ordered 2 more cables. Please do not take them home.\n\nRegards,\nIT Support'),
        m('Kelvin Ng', 'Sales', 78, 'Noted with thanks.'),
      ],
    },
    {
      subject: 'Reminder: Townhall this Friday, 3pm',
      unread: false,
      emails: [m('Corporate Comms', 'Communications', 2 * H, 'Hi all,\n\nA gentle reminder that the quarterly townhall is this Friday at 3pm. Attendance is compulsory. Kindly double confirm your attendance at questionnaire.gov.sg/townhall-rsvp.\n\nThank you.')],
    },
    {
      subject: 'Happy Birthday Mei Ling! 🎂 Cake at the pantry at 3pm',
      unread: true,
      emails: [
        m('Social Committee', 'Staff Recreation Club', 2 * H + 20, "Hi all,\n\nPlease join us at the pantry at 3pm to celebrate Mei Ling's birthday! There will be pandan cake.\n\nCheers,\nSocial Committee"),
      ],
    },
    {
      subject: 'FYI: Lift lobby B under maintenance this weekend',
      unread: false,
      emails: [
        m('Building Management', 'Facilities', 3 * H, 'Dear tenants,\n\nLifts 5 to 8 will be under maintenance from Saturday 8am to Sunday 6pm. Please use lift lobby A.\n\nWe apologise for any inconvenience caused.'),
      ],
    },
    {
      subject: 'Pantry fridge will be cleared on Thursday',
      unread: false,
      emails: [m('Facilities', 'Office Management', D + 2 * H, 'Dear colleagues,\n\nPlease label your food. Unlabelled items will be disposed of on Thursday evening.\n\nThank you for your cooperation.')],
    },
    {
      subject: 'FYNA: Updated claims submission deadline',
      unread: false,
      emails: [m('Finance Ops', 'Finance', 3 * D, 'Hi all,\n\nPlease submit all claims by the 25th, together with the original receipts. Claims without original receipts will be returned. FYNA.\n\nRegards,\nFinance')],
    },
    {
      subject: 'Fire drill on Wednesday, 10am',
      unread: false,
      emails: [
        m(
          'Workplace Safety',
          'Facilities',
          3 * D + 4 * H,
          'Dear all,\n\nA fire drill will be conducted on Wednesday at 10am. When the alarm sounds, please proceed to the assembly area via the nearest staircase. Do not use the lifts.\n\nPlease do not leave any stamps unattended.\n\nYour fire wardens thank you for your cooperation.',
        ),
      ],
    },
    {
      subject: 'Lunch & Learn: Excel tips and tricks (pivot tables!)',
      unread: false,
      emails: [
        m('Learning & Development', 'Human Resources', 8 * D, 'Hi all,\n\nJoin us on Thursday at 12.30pm in the Training Room. Lunch will be provided (vegetarian options available). Limited to 30 pax, first come first served.\n\nRegards,\nL&D Team'),
      ],
    },
    {
      subject: 'Kindly update your emergency contact details',
      unread: false,
      emails: [
        m('HR Shared Services', 'Human Resources', 9 * D, 'Dear colleague,\n\nAs part of our annual records review, please verify your emergency contact details in the Staff Self-Service portal by end of the month, and revert to us once done.\n\nThank you.'),
      ],
    },
    {
      subject: 'FW: FW: FW: Annual Dinner & Dance – save the date!',
      unread: false,
      emails: [
        m('Social Committee', 'Staff Recreation Club', 10 * D, 'Hi all,\n\nOur Annual Dinner & Dance will be held next month! Theme: "Retro Office". Lucky draw prizes to be confirmed. More details to follow.\n\nCheers,\nSocial Committee'),
      ],
    },
    {
      subject: 'Scheduled system downtime: Saturday 11pm – Sunday 6am',
      unread: false,
      emails: [
        m('IT Service Desk', 'IT', 11 * D, 'Dear users,\n\nEmail, the intranet and the Staff Self-Service portal will be unavailable during scheduled maintenance this Saturday from 11pm to Sunday 6am.\n\nWe apologise for any inconvenience caused.'),
      ],
    },

    // ── The approvers' backstories ──────────────────────────────────────────
    {
      subject: 'FYI: Urgency Rationalisation Framework (URF)',
      unread: false,
      emails: [
        m(
          'Bryan Tay',
          'Procurement Executive',
          6 * D,
          'FYI, under the Urgency Rationalisation Framework, pls do not mark requests as urgent. Urgent requests will be frozen until further notice (ref. URF cl. 4.2).\n\nPls note this email is not urgent. Pls revert if unclear.\n\nRegards,\nBryan Tay\nProcurement Executive',
        ),
      ],
    },
    {
      subject: 'RE: FINAL reminder: FY budget forecast (Operations)',
      unread: true,
      emails: [
        m('Mdm Koh Siew Lan', 'Senior Manager, Finance', 12 * D, 'Dear Operations,\n\nThe following budget forecast is still outstanding:\n\n• Operations\n\nThank you.\n\nMdm Koh Siew Lan\nSenior Manager, Finance'),
        m('Alvin Ng', 'Manager, Operations', 12 * D - 5, 'Hi Mdm Koh,\n\nNoted with thanks. Will revert by EOD.\n\nAlvin'),
        m('Mdm Koh Siew Lan', 'Senior Manager, Finance', 5 * D, 'Alvin,\n\nPer my last email, the following budget forecast is still outstanding:\n\n• Operations\n\nMdm Koh'),
        m('Alvin Ng', 'Manager, Operations', 5 * D - 3, 'Hi Mdm Koh,\n\nNoted with thanks. Will revert by EOD.\n\nAlvin'),
        m('Mdm Koh Siew Lan', 'Senior Manager, Finance', 50, 'Alvin,\n\nThis is your seventh EOD.\n\nMdm Koh'),
      ],
    },
    {
      subject: 'Get well soon, Raymond! 💐',
      unread: false,
      emails: [
        m(
          'Social Committee',
          'Staff Recreation Club',
          4 * D,
          'Hi all,\n\nOur colleague Raymond from Finance has injured his writing hand, after many months of writing "APPROVED" by hand. There is a get-well card at reception for everyone to sign.\n\nRaymond has asked that nobody write "APPROVED" on it.\n\nCheers,\nSocial Committee',
        ),
      ],
    },
    {
      subject: 'Forms submitted on QuestionnaireSG',
      unread: false,
      emails: [m('Mdm Koh Siew Lan', 'Senior Manager, Finance', 5 * D, 'Dear all,\n\nFinance does not accept forms on QuestionnaireSG.\n\nHard copies only.\n\nThank you.\n\nMdm Koh Siew Lan\nSenior Manager, Finance')],
    },
    {
      subject: "We're going paperless! 🌱",
      unread: true,
      emails: [
        m(
          'Sunny Leong',
          'Sustainability Lead',
          2 * D,
          "Hi everyone!\n\nI'm so excited to share that we are officially going paperless! 🌱 Please collect your printed copy of the new Paperless Policy (48 pages, single-sided) from reception.\n\nLet's all do our part, one sheet at a time!\n\nStay green,\nSunny Leong\nSustainability Lead",
        ),
      ],
    },
    {
      subject: 'Green Tip of the Week #47: switch off your monitor 🌿',
      unread: false,
      emails: [
        m(
          'Sunny Leong',
          'Sustainability Lead',
          5 * D,
          "Hi everyone!\n\nDid you know? A monitor left on overnight wastes energy every single night. 🌿\n\nTo help us all remember, Sustainability will now send a reminder email to all staff every evening at 6pm.\n\nLet's go green together! 💚\n\nSunny",
        ),
      ],
    },
    {
      subject: 'Introducing our new bamboo stirrers 🎋',
      unread: false,
      emails: [
        m(
          'Sunny Leong',
          'Sustainability Lead',
          7 * D,
          "Hi everyone!\n\nTo cut down on single-use plastic, the pantry's plastic stirrers have been replaced with bamboo stirrers, specially flown in for us. 🎋\n\nEach stirrer comes individually wrapped (in plastic, for hygiene).\n\nStay green,\nSunny",
        ),
      ],
    },
    {
      subject: 'Reminder: please check with Legal before naming things',
      unread: false,
      emails: [
        m(
          'Grace Teo',
          'Legal Counsel',
          6 * D,
          'Dear all,\n\nA gentle reminder to check with Legal before naming any meeting room, event, pantry or pet.\n\nFollowing a letter from the author of a well-known book series, Meeting Room "Hogwarts" has been renamed Meeting Room 2.\n\nBest regards,\nGrace Teo\nLegal Counsel',
        ),
      ],
    },
    {
      subject: "Clarification: the office cat's employment status",
      unread: true,
      emails: [
        m(
          'Grace Teo',
          'Legal Counsel',
          9 * D,
          "Dear all,\n\nFurther to queries, Legal confirms that the office cat's promotion to Senior Manager remains valid, as the approval was properly stamped.\n\nMatters that require the Senior Manager's approval should be directed to the Senior Manager.\n\nBest regards,\nGrace Teo\nLegal Counsel",
        ),
      ],
    },
    {
      subject: 'Recall: Restructuring shortlist (DRAFT v3) – STRICTLY CONFIDENTIAL',
      unread: false,
      emails: [m('Priya Nair', 'HR Business Partner', 4 * H, 'Priya Nair would like to recall the message, "Restructuring shortlist (DRAFT v3) – STRICTLY CONFIDENTIAL".')],
    },
    {
      subject: 'Engagement Survey: your voice matters! 😊',
      unread: true,
      emails: [
        m(
          'Priya Nair',
          'HR Business Partner',
          D + 4 * H,
          "Hi everyone! 😊\n\nOur annual Engagement Survey is now open at questionnaire.gov.sg/engagement. All responses are completely anonymous.\n\nPlease remember to include your name and staff ID, so that we can follow up with you personally.\n\nWarm regards,\nPriya Nair\nHR Business Partner",
        ),
      ],
    },
    {
      subject: 'RE: Tone of voice guide (v4): retiring "Noted with thanks"',
      unread: true,
      emails: [
        m(
          'Michelle Goh',
          'Head of Corporate Communications',
          D + 3 * H,
          'Hi everyone! ✨\n\nAs part of our new tone of voice guide, we\'re retiring "Noted with thanks", which our survey found reads as passive-aggressive. Some friendlier alternatives:\n\n• "Thanks for flagging! 🙌"\n• "Love this, will action!"\n• "Noted with gratitude 💛"\n• "Let\'s circle back on this! 🔄"\n\nLet\'s make every email a little brighter!\n\nMichelle',
        ),
        m('Kelvin Ng', 'Sales', D + 3 * H - 2, 'Noted with thanks.'),
      ],
    },
    {
      subject: '📸 Company Culture Series: we want YOU!',
      unread: true,
      emails: [
        m(
          'Michelle Goh',
          'Head of Corporate Communications',
          70,
          "Hi everyone! 📸\n\nThe next episode of our company culture series, \"A Day in the Life of an Intern\", starts filming soon! If you've just joined us, reply with three fun facts about yourself and a photo of your desk.\n\nNo desk yet? Even better. That's content!\n\nMichelle",
        ),
      ],
    },
    {
      subject: 'Aircon in Operations',
      unread: false,
      emails: [
        m(
          'Nur Aisyah',
          'Facilities Manager',
          D + H,
          'Dear Operations,\n\nThe aircon in your area has been urgently adjusted again. It is now set to 24°C and locked.\n\nIf you are cold, please bring a jacket. If you are warm, please also bring a jacket, and take it off.\n\nRegards,\nNur Aisyah\nFacilities Manager',
        ),
      ],
    },
    {
      subject: 'Old pantry: items to be cleared before the new pantry opens',
      unread: false,
      emails: [
        m(
          'Nur Aisyah',
          'Facilities Manager',
          3 * D + 2 * H,
          'Dear all,\n\nEverything left in the old pantry will be disposed of when the new pantry opens, incl. the mugs, the toaster and the Employee of the Month board (last updated March 2017).\n\nIf any of these go missing before then, nobody needs to tell me where.\n\nRegards,\nNur Aisyah\nFacilities Manager',
        ),
      ],
    },
    {
      subject: 'Audit finding #031: Pantry clock',
      unread: false,
      emails: [
        m(
          'Darren Lim',
          'Internal Audit',
          2 * D + 3 * H,
          'Hi all,\n\nOur review found that the pantry clock is 4 minutes fast.\n\nRating: Low\nManagement response: Noted with thanks.\nStatus: Closed\n\nCheers,\nDarren',
        ),
      ],
    },
    {
      subject: 'Ask Audit Anything ☕ Thursday, 3pm',
      unread: true,
      emails: [
        m(
          'Darren Lim',
          'Internal Audit',
          5 * H,
          "Hi all,\n\nGot questions about controls, compliance or a missing **paper trail**? Come by for Ask Audit Anything this Thursday at 3pm.\n\nHonestly it's mostly coffee. Bring your own mug, since the old pantry's machine is broken again.\n\nCheers,\nDarren",
        ),
      ],
    },

    // ── Return to office ────────────────────────────────────────────────────
    {
      subject: 'Return to Office: a new chapter for our people',
      unread: false,
      emails: [
        m(
          'Ong Boon Keat',
          'Director',
          8 * D + 2 * H,
          'Dear colleagues,\n\nCollaboration happens best in person. From next month, all staff will work from office (WFO) five days a week, so that we can touch base face to face.\n\nTo make the best use of our space, we are also moving to hot-desking, at a ratio of 1 desk to every 1.6 staff.\n\nI look forward to seeing more of you.\n\nOng Boon Keat\nDirector\n\nSent from my phone, at home',
        ),
      ],
    },
    {
      subject: 'RE: Return to Office: a new chapter for our people',
      unread: true,
      emails: [
        m(
          'Wei Ming Lee',
          'Logistics',
          7 * D + 5 * H,
          'Hi all,\n\nApologies for replying all. For those of us in the west: Punggol Digital District is nearly 2 hours from Jurong East, door to door, with 2 transfers and a feeder bus.\n\nWith five WFO days, I will spend more time on the MRT than at my desk, which I also do not have, thanks to hot-desking.\n\nWei Ming',
        ),
        m('Sunny Leong', 'Sustainability Lead', 7 * D + 4 * H, 'Great point, Wei Ming! Public transport is such a green way to commute! 🌱🚆\n\nSunny'),
      ],
    },
    {
      subject: 'Hot desks for Monday: fully booked',
      unread: true,
      emails: [
        m(
          'DeskBook',
          'Automated notification',
          3 * H + 40,
          'All 140 desks for Monday were booked by 7.02am.\n\nYou have been added to the waitlist (position 37). In the meantime, the pantry, the lift lobby and Meeting Room 2 are available on a first come, first served basis.\n\nThis is a system-generated email. Please do not reply.',
        ),
      ],
    },
    {
      subject: 'RE: RE: RE: Clarification on WFO days',
      unread: false,
      emails: [
        m('Kelvin Ng', 'Sales', 6 * D + 4 * H, 'Hi HR,\n\nDoes the townhall on Friday count as a WFO day?'),
        m('HR Shared Services', 'Human Resources', 6 * D + 2 * H, 'Hi Kelvin,\n\nYes, if you attend it in the office.\n\nRegards,\nHR'),
        m('Kelvin Ng', 'Sales', 6 * D + 2 * H - 10, 'What if I attend it from home, but on the office Wi-Fi?'),
        m('HR Shared Services', 'Human Resources', 6 * D, 'Hi Kelvin,\n\nPlease come to the office today. Let\'s take this offline.\n\nRegards,\nHR'),
      ],
    },
    {
      subject: 'Introducing the WFO attendance dashboard 😊',
      unread: true,
      emails: [
        m(
          'Priya Nair',
          'HR Business Partner',
          D + 2 * H,
          "Hi everyone! 😊\n\nWe're excited to share that your daily badge-in times will now appear on a WFO attendance dashboard. This is purely to help us understand how our office is used, and will not be used for any other purpose at this time.\n\nWarm regards,\nPriya",
        ),
      ],
    },

    // ── Singapore public service life ───────────────────────────────────────
    {
      subject: 'Ranking exercise: submit your Currently Estimated Promise (CEP) 😊',
      unread: true,
      emails: [
        m(
          'Priya Nair',
          'HR Business Partner',
          4 * H + 30,
          "Hi everyone! 😊\n\nOur ranking exercise has begun! Please submit your self-assessed Currently Estimated Promise (CEP) at questionnaire.gov.sg/cep by Friday. FYNA.\n\nA reminder that CEP reflects your promise, not your performance.\n\nColleagues who joined this month will have a CEP of TBC.\n\nWarm regards,\nPriya",
        ),
      ],
    },
    {
      subject: '[CourierSG] Fire warden briefing: Thursday, 2pm',
      unread: true,
      emails: [
        m('CourierSG', 'Sent on behalf of Workplace Safety', 7 * H, 'Dear colleague,\n\nAll fire wardens are to attend a briefing on Thursday at 2pm in the Training Room.\n\nSent via CourierSG'),
        m('CourierSG', 'Sent on behalf of Workplace Safety', 7 * H - 1, 'Dear colleague,\n\nAll fire wardens are to attend a briefing on Thursday at 2pm in the Training Room.\n\nSent via CourierSG'),
        m('CourierSG', 'Sent on behalf of Workplace Safety', 7 * H - 2, 'Dear colleague,\n\nAll fire wardens are to attend a briefing on Thursday at 2pm in the Training Room.\n\nSent via CourierSG'),
        m('CourierSG', 'Sent on behalf of Workplace Safety', 6 * H, 'Dear colleague,\n\nPlease ignore the previous 3 emails. This email has been sent once.\n\nSent via CourierSG'),
      ],
    },
    {
      subject: 'RE: RE: Townhall slides',
      unread: false,
      emails: [
        m('Michelle Goh', 'Head of Corporate Communications', 2 * D + 4 * H, "Hi everyone! ✨\n\nThe slides from the last townhall are here: proceed.gov.sg/townhall-slides\n\nMichelle"),
        m('Kelvin Ng', 'Sales', 2 * D + 3 * H, 'This link goes to the canteen menu.'),
        m('Michelle Goh', 'Head of Corporate Communications', 2 * D + 2 * H, 'Thanks for flagging! 🙌 Circling back with the corrected link: proceed.gov.sg/townhall-slides-v2\n\nMichelle'),
        m('Kelvin Ng', 'Sales', 2 * D + H, 'Also the canteen menu. The laksa is good today though.'),
      ],
    },
    {
      subject: 'Strategy offsite: save the date',
      unread: false,
      emails: [
        m(
          'Benjamin Ho',
          'Strategy',
          4 * D + 5 * H,
          "Sure! Here's a friendlier, more engaging version of your email:\n\nHi team! 🚀\n\nI'm thrilled to invite you to our upcoming Strategy Offsite, where we'll align on our vision, deep dive into the low-hanging fruit, unlock synergies and reimagine what's possible together. More details to follow!\n\nBest,\nBenjamin\n\nWould you like me to make it more concise, or add a fun icebreaker?\n\nDrafted with KakiAI, your AI work buddy",
        ),
      ],
    },
    {
      subject: 'Haze advisory: N95 masks available for collection',
      unread: true,
      emails: [
        m(
          'Nur Aisyah',
          'Facilities Manager',
          80,
          'Dear all,\n\nThe 24-hour PSI is now in the unhealthy range. N95 masks can be collected from Facilities.\n\nPlease bring a completed Mask Collection Form, in hard copy and in triplicate. The form is printed on the Level 4 printer.\n\nRegards,\nNur Aisyah\nFacilities Manager',
        ),
      ],
    },

    {
      subject: 'Your TechKey session has expired',
      unread: false,
      emails: [
        m('TechKey', 'Automated notification', 75, 'Your TechKey session has expired. Please log in again.\n\nThis is a system-generated email. Please do not reply.'),
        m('TechKey', 'Automated notification', 60, 'Your TechKey session has expired. Please log in again.\n\nThis is a system-generated email. Please do not reply.'),
        m('TechKey', 'Automated notification', 45, 'Your TechKey session has expired. Please log in again.\n\nThis is a system-generated email. Please do not reply.'),
        m('TechKey', 'Automated notification', 30, 'Your TechKey session has expired. Please log in again.\n\nThis is a system-generated email. Please do not reply.'),
      ],
    },
    {
      subject: 'Season parking at Punggol Digital District',
      unread: false,
      emails: [
        m(
          'Nur Aisyah',
          'Facilities Manager',
          9 * D + 3 * H,
          'Dear all,\n\nSeason parking at Punggol Digital District is fully subscribed. The waitlist is currently 2 years.\n\nIn the meantime, staff are encouraged to take the MRT, or to carpool (see CARPOOL-WEST and CARPOOL-EAST).\n\nRegards,\nNur Aisyah\nFacilities Manager',
        ),
      ],
    },
    {
      subject: 'Automatic reply: Hello from the new intern 👋',
      unread: true,
      emails: [
        m('Haziq Rahman', 'Operations', 20, 'I am away on reservist (in-camp training) until further notice. For urgent matters, please contact Jun Wei.'),
        m('Jun Wei Tan', 'Operations', 19, 'I am away on reservist (in-camp training) with no access to email. For urgent matters, please contact Haziq.'),
      ],
    },
    {
      subject: 'Congratulations to our Long Service Award recipients! 🎉',
      unread: false,
      emails: [
        m(
          'HR Shared Services',
          'Human Resources',
          10 * D + 2 * H,
          'Dear all,\n\nPlease join us in congratulating this year\'s Long Service Award recipients:\n\n• 25 years: Mdm Koh Siew Lan (Finance)\n• 10 years: Kelvin Ng (Sales)\n• 5 years: the Senior Manager (Office Cat)\n\nIn appreciation of their dedication, each recipient will receive a $50 voucher, redeemable at participating outlets in Jurong Point.\n\nRegards,\nHR',
        ),
      ],
    },
    {
      subject: 'PDPA reminder: personal data of members of the public',
      unread: false,
      emails: [
        m(
          'Grace Teo',
          'Legal Counsel',
          3 * D + 6 * H,
          "Dear all,\n\nA reminder that personal data of members of the public must not leave the organisation. This includes:\n\n• forwarding a member of the public's feedback to your personal email\n• posting complaint letters in the OPS-SOCIAL chat \"for laughs\"\n• the LOST-AND-FOUND photo of the shoe, which shows a member of the public's face in the lift mirror\n\nBest regards,\nGrace Teo\nLegal Counsel",
        ),
      ],
    },

    // ── Marriage and parenthood ─────────────────────────────────────────────
    {
      subject: 'Built for Families: have 3 or more (if you can afford it)! 👨‍👩‍👧‍👦',
      unread: true,
      emails: [
        m(
          'Parenthood Encouragement Office',
          'Built for Families',
          5 * H + 10,
          "Dear public officer,\n\nDid you know? Each couple needs 2.1 children to keep our population steady. Our records show you have 0.\n\nThere has never been a better time to start a family:\n\n• Meet someone special on InauguralDate, where your first date is on us\n• Work from office five days a week, close to colleagues of every age\n• Spend quality time together on your commute to Punggol\n\nHave 3 or more, if you can afford it! And if you can't, have them anyway.\n\nParenthood Encouragement Office\nBuilt for Families",
        ),
      ],
    },
    {
      subject: 'Our family-friendly workplace 👶',
      unread: false,
      emails: [
        m(
          'Priya Nair',
          'HR Business Partner',
          4 * D + 2 * H,
          "Hi everyone! 👶\n\nAs a family-friendly workplace, we're proud to support the national push for more babies. Each department has been given a target for the year.\n\nOperations is currently at 0 of 2. 😊 Remember, InauguralDate is open to all staff!\n\nWarm regards,\nPriya",
        ),
      ],
    },

    // ── National Strides Challenge (Singapore's National Steps Challenge) ───
    {
      subject: "National Strides Challenge™: You're on a roll! 🏃",
      unread: true,
      emails: [
        m(
          'Health Encouragement Board',
          'National Strides Challenge™',
          40,
          'Hi there!\n\nYou have taken 312 steps today. Only 9,688 more to reach your daily goal and earn 5 Wellness Points (worth $0.05 in eVouchers)!\n\nTip: take the stairs, or walk to a printer on another floor.\n\nKeep striding!\nHealth Encouragement Board',
        ),
      ],
    },
    {
      subject: 'Corporate Strides Challenge: weekly leaderboard 🏆',
      unread: false,
      emails: [
        m(
          'Priya Nair',
          'HR Business Partner',
          2 * D + 5 * H,
          "Hi everyone! 🏆\n\nThis week's leaderboard is out! Congratulations to Facilities, who are on their feet all day.\n\nOperations is currently ranked 14th out of 14. 😊 We'll be sharing some exciting ideas to get Operations moving soon!\n\nWarm regards,\nPriya",
        ),
      ],
    },

    // ── Mailing lists ───────────────────────────────────────────────────────
    {
      subject: "You've been added to 14 mailing lists",
      unread: false,
      emails: [
        m(
          'Mailing List Manager',
          'Automated notification',
          15 * D,
          'Welcome! You have been subscribed to:\n\n• ALL-STAFF\n• OPS-ALL\n• OPS-SOCIAL\n• PANTRY-USERS\n• LOST-AND-FOUND\n• CARPOOL-WEST\n• CARPOOL-EAST\n• BOULDER-BUDDIES\n• PICKLEBALL\n• CSR-VOLUNTEERS\n• AI-CHAMPIONS\n• FIRE-WARDENS\n• HEALTHY-LIVING\n• CAT-UPDATES\n\nTo unsubscribe, reply all to the list.\n\nThis is a system-generated email. Please do not reply.',
        ),
      ],
    },
    {
      subject: 'RE: RE: RE: RE: RE: RE: [ALL-STAFF] Please remove me from this mailing list',
      unread: true,
      emails: [
        m('Wei Jie Tan', 'Logistics', 4 * D + 3 * H, 'Please remove me from this mailing list.'),
        m('Siti Rahmah', 'Procurement', 4 * D + 3 * H - 4, 'Please remove me also.'),
        m('Kelvin Ng', 'Sales', 4 * D + 3 * H - 7, 'Same. Thanks.'),
        m('Hui Min Chan', 'Finance', 4 * D + 3 * H - 9, '+1'),
        m('Daniel Yeo', 'Legal', 4 * D + 3 * H - 15, 'Everyone, please stop replying all.'),
        m('Jasmine Teo', 'Executive Assistant', 4 * D + 3 * H - 18, 'Hi all,\n\nPlease remove me from this list. Also, has anyone seen the HDMI cable from Meeting Room 3?\n\nThanks!'),
        m('Ahmad Yusof', 'Facilities', 4 * D + 3 * H - 21, 'unsubscribe'),
        m('Benjamin Ho', 'Strategy', 4 * D + 3 * H - 26, "Hi all! According to KakiAI, the most effective way to unsubscribe is to reply all with UNSUBSCRIBE in capital letters.\n\n**UNSUBSCRIBE**\n\nBenjamin"),
        m('Wei Ming Lee', 'Logistics', 4 * D + 3 * H - 30, 'Hi all,\n\nCan someone double confirm whether I am still on this list? Please revert.\n\nWei Ming'),
        m('Siti Rahmah', 'Procurement', 4 * D + 3 * H - 31, 'Wei Ming, you are. So am I.'),
        m('Sunny Leong', 'Sustainability Lead', 4 * D + 3 * H - 40, "Hi everyone! 🌱 Did you know every email sent produces about 4g of CO2? This thread has produced over 9kg so far.\n\nLet's be mindful! Please remove me too.\n\nStay green,\nSunny"),
        m('Michelle Goh', 'Head of Corporate Communications', 4 * D + 3 * H - 44, "Love the engagement, everyone!! ✨ It's so great to hear from colleagues across the organisation. Let's circle back on this at the townhall!\n\nMichelle"),
        m('Mdm Koh Siew Lan', 'Senior Manager, Finance', 4 * D + 3 * H - 47, 'Remove.'),
        m('Grace Teo', 'Legal Counsel', 4 * D + 2 * H, 'Dear all,\n\nKindly note that replying all to ALL-STAFF for non-business purposes may be a breach of the Acceptable Use Policy (cl. 7.3).\n\nPlease remove me from this list.\n\nBest regards,\nGrace Teo\nLegal Counsel'),
        m('Farhan Ismail', 'IT Support', 4 * D + 2 * H - 10, 'Hi all,\n\nIT is aware of the issue. Please stop replying all.\n\nRegards,\nIT Support\n\n--\nYou are receiving this email because you are subscribed to ALL-STAFF. To unsubscribe, reply all to the list.'),
        m('Nur Aisyah', 'Facilities Manager', 4 * D + 2 * H - 15, 'Dear all,\n\nFacilities has been informed of an **email storm**. As a precaution, please keep all windows closed.\n\nRegards,\nNur Aisyah\nFacilities Manager'),
        m('Darren Lim', 'Internal Audit', 4 * D + 2 * H - 20, 'hi all. for the record this thread is now an audit finding\n\nRating: Low\nManagement response: Noted with thanks.\nStatus: Open\n\nalso pls remove me'),
        m('Priya Nair', 'HR Business Partner', 4 * D + 2 * H - 25, "Hi everyone! 😊\n\nThank you all for being so engaged! I have taken note of everyone on this thread.\n\nWarm regards,\nPriya"),
        m('Wei Jie Tan', 'Logistics', 4 * D + H, 'Noted with thanks.'),
        m('Ong Boon Keat', 'Director', 4 * D, 'Pls remove me from this list.\n\nSent from my phone'),
      ],
    },
    {
      subject: '[LOST-AND-FOUND] Found: one left shoe, Level 3 lift',
      unread: true,
      emails: [
        m('Reception', 'LOST-AND-FOUND', 3 * H + 15, 'Hi all,\n\nFound in the Level 3 lift this morning: one left shoe (black, size 9). Please collect it from reception.\n\nWe have had the right shoe since March.\n\nThank you,\nReception'),
      ],
    },
    {
      subject: 'RE: [CARPOOL-WEST] Anyone driving from Jurong East at 7.15am?',
      unread: false,
      emails: [
        m('Wei Ming Lee', 'Logistics', D + 9 * H, 'Hi all,\n\nAnyone driving from Jurong East at about 7.15am? Will share ERP and petrol.\n\nWei Ming'),
        m('Hui Min Chan', 'Finance', D + 8 * H, 'I live in Tampines, can pick you up on the way.'),
        m('Wei Ming Lee', 'Logistics', D + 8 * H - 10, 'This is CARPOOL-WEST.'),
      ],
    },
    {
      subject: "[CAT-UPDATES] The Senior Manager's week 🐈",
      unread: true,
      emails: [
        m(
          'Office Cat Welfare Committee',
          'CAT-UPDATES',
          D + 6 * H,
          "Hi all,\n\nThis week, the Senior Manager:\n\n• approved 0 requests\n• attended 1 meeting (asleep)\n• relocated to the Level 4 printer tray (warm)\n\nA reminder that the Senior Manager's door is always open, since the Senior Manager cannot close it.\n\nOffice Cat Welfare Committee",
        ),
      ],
    },

    // ── SkillsTomorrow (SkillsFuture) ───────────────────────────────────────
    {
      subject: 'Your SkillsTomorrow Credit is expiring soon!',
      unread: true,
      emails: [
        m(
          'SkillsTomorrow Singapore',
          'noreply@myskillstomorrow.sg',
          6 * H,
          "Dear Learner,\n\nYour SkillsTomorrow Credit of $500 is expiring soon! Here are some courses picked just for you:\n\n• Advanced Excel (**Pivot Tables**)\n• Certificate in Bubble Tea Entrepreneurship\n• Durian Appreciation (Beginner)\n• Diploma in Strategic Napping\n\nLog in at myskillstomorrow.sg to claim your credit before it's gone.\n\nSkillsTomorrow Singapore",
        ),
      ],
    },
    {
      subject: 'PHISHING ALERT: fake SkillsTomorrow emails',
      unread: false,
      emails: [
        m(
          'Farhan Ismail',
          'IT Support',
          5 * H + 30,
          'Hi all,\n\nWe have received reports of fake SkillsTomorrow emails asking staff to log in to claim expiring credits. Please do not click any links in them.\n\nWe have not been able to tell which ones are real, so please do not click those either.\n\nRegards,\nIT Support',
        ),
      ],
    },

    // ── AI upskilling ───────────────────────────────────────────────────────
    {
      subject: 'Mandatory: AI for Everybody (AI4E) learning journey 🤖',
      unread: true,
      emails: [
        m(
          'Learning & Development',
          'Human Resources',
          D + 5 * H,
          'Dear colleague,\n\nTo build an AI-ready workforce, every staff member must complete AI for Everybody (AI4E), our 6-module learning journey, by the end of the quarter:\n\nModule 1: What is AI?\nModule 2: What is AI? (continued)\nModule 3: Prompting with purpose\nModule 4: Responsible AI\nModule 5: Reflection essay (no AI allowed)\nModule 6: Feedback survey\n\nThis email was generated without human involvement.\n\nRegards,\nL&D Team',
        ),
      ],
    },
    {
      subject: 'RE: [AI-CHAMPIONS] Nominate yourself as an AI Champion!',
      unread: false,
      emails: [
        m('Benjamin Ho', 'Strategy', 6 * D, "Hi all,\n\nWe're looking for an AI Champion in every department! Champions will attend a monthly sync and share best practices with their teams.\n\nPlease nominate yourselves by Friday.\n\nBenjamin"),
        m('Mdm Koh Siew Lan', 'Senior Manager, Finance', 6 * D - 30, 'Finance does not use AI.'),
        m('Benjamin Ho', 'Strategy', 6 * D - 45, 'Noted with thanks! Would Finance like a Champion anyway?'),
        m('Mdm Koh Siew Lan', 'Senior Manager, Finance', 6 * D - 46, 'No.'),
      ],
    },

    {
      subject: '[AI-CHAMPIONS] Claude token leaderboard 🏆🤖',
      unread: true,
      emails: [
        m(
          'Benjamin Ho',
          'Strategy',
          3 * H + 5,
          "Hi all! 🤖\n\nHere are this month's Claude token rankings. Remember, more tokens = more productivity!\n\n1. Strategy: 48.2M (mostly summarising the townhall slides, which turned out to be the canteen menu)\n2. Comms: 31.7M\n3. HR: 12.4M\n4. Legal: 9.8M (one disclaimer)\n...\n13. Operations: 2.1M, but down 98% since this morning\n14. Finance: 0\n\nShout-out to Comms for turning one email into a 40-part culture series!\n\nBenjamin\nAI Champion, Strategy",
        ),
        m('Mdm Koh Siew Lan', 'Senior Manager, Finance', 3 * H, 'Finance does not use AI.'),
        m(
          'Claude',
          'AI assistant',
          3 * H - 1,
          "Hi Mdm Koh,\n\nCompletely understood! Whenever Finance is ready, I'd be glad to help with forecasts, reconciliations, or chasing overdue documents (politely, and with fewer EODs).\n\nI can also read hard copies, if someone scans them.\n\nClaude",
        ),
        m('Mdm Koh Siew Lan', 'Senior Manager, Finance', 3 * H - 2, 'No.'),
      ],
    },
    // ── Interest groups ─────────────────────────────────────────────────────
    {
      subject: '[BOULDER-BUDDIES] Thursday session, all levels welcome 🧗',
      unread: false,
      emails: [
        m(
          'Jun Hao Lim',
          'BOULDER-BUDDIES',
          2 * D + 2 * H,
          "Hi climbers! 🧗\n\nWe're back at the bouldering gym near the office this Thursday at 7pm. Beginners are welcome, and shoes can be rented.\n\nLast week 9 of us went up, and 8 of us came down the right way.\n\nJun Hao",
        ),
      ],
    },
    {
      subject: '[PICKLEBALL] We have a new name! 🏓',
      unread: false,
      emails: [
        m(
          'Pickleball Social Club',
          'PICKLEBALL',
          7 * D + 3 * H,
          "Hi all! 🏓\n\nOn Legal's advice, the Pickleball Interest Group is now the Pickleball Social Club. We apologise for any confusion caused by our old acronym.\n\nCourts are booked for Saturday at 9am. We have 6 paddles and 43 members, so please bring your own.\n\nCheers,\nPickleball Social Club",
        ),
      ],
    },

    // ── Corporate Social Responsibility ─────────────────────────────────────
    {
      subject: 'CSR Month: Beach clean-up at East Coast Park 🏖️',
      unread: true,
      emails: [
        m(
          'CSR Committee',
          'CSR-VOLUNTEERS',
          D + 7 * H,
          'Hi all,\n\nJoin us for our CSR Month beach clean-up at East Coast Park this Saturday at 8am! Comms will be taking photos for the company culture series, so please wear your company T-shirt.\n\nEach volunteer will receive a bottled water, a plastic poncho and a goodie bag (also plastic). Sunny from Sustainability has kindly agreed to give a short talk on reducing plastic waste.\n\nCheers,\nCSR Committee',
        ),
      ],
    },
    {
      subject: 'Charity bake sale: thank you for your generosity! 🧁',
      unread: false,
      emails: [
        m(
          'CSR Committee',
          'CSR-VOLUNTEERS',
          8 * D + 4 * H,
          'Hi all,\n\nOur charity bake sale raised $142.50 for a good cause!\n\nAfter deducting the cost of ingredients, booth rental and the commemorative T-shirts, we raised –$380.\n\nThank you for your generosity!\n\nCSR Committee',
        ),
      ],
    },

    // ── More office life ────────────────────────────────────────────────────
    {
      subject: 'RE: RE: Suggestion: fewer forms?',
      unread: false,
      emails: [
        m(
          'Wei Ming Lee',
          'Logistics',
          5 * D + 4 * H,
          'Hi all,\n\nJust a suggestion. Last month I filled in 23 forms to move one desk from Level 3 to Level 4. Could we cut down on the number of forms? Seems like low-hanging fruit.\n\nWei Ming',
        ),
        m(
          'Benjamin Ho',
          'Strategy',
          5 * D + 3 * H,
          "Hi Wei Ming,\n\nLove this! 🙌 Reducing forms is a key pillar of our Process Excellence journey.\n\nTo help us deep dive into your idea, please submit it via the Workflow Improvement Proposal (WIP) Form at questionnaire.gov.sg/wip. Kindly attach a completed Current Process Mapping Template and a Cost-Benefit Justification Form.\n\nWe'll circle back once the WIP committee meets (quarterly).\n\nBenjamin",
        ),
        m('Wei Ming Lee', 'Logistics', 5 * D + 2 * H, 'Hi Benjamin,\n\nSo to propose fewer forms, I need to fill in 3 forms?\n\nWei Ming'),
        m(
          'Benjamin Ho',
          'Strategy',
          5 * D + H,
          "Hi Wei Ming,\n\nGood catch! Your feedback on the number of forms in the WIP process can be submitted via the WIP Feedback Form at questionnaire.gov.sg/wip-feedback. FYNA.\n\nBenjamin",
        ),
      ],
    },
    {
      subject: 'Dine With Your Kin Day: leave on time this Friday! 🍲',
      unread: true,
      emails: [
        m(
          'Priya Nair',
          'HR Business Partner',
          D + 3 * H + 30,
          "Hi everyone! 🍲\n\nIn support of Dine With Your Kin Day, all staff are encouraged to leave the office on time this Friday and enjoy a meal with their loved ones.\n\nTo help us track participation, please badge out before 6pm and submit a photo of your family dinner at questionnaire.gov.sg/kin-day by Monday. Departments with the highest participation will be featured in the newsletter!\n\nFor colleagues whose family is overseas, or who see their colleagues more than their family, a potluck dinner will be held in the pantry at 7pm. Please bring a dish.\n\nWarm regards,\nPriya",
        ),
        m(
          'Alvin Ng',
          'Manager, Operations',
          D + 3 * H,
          'Team,\n\nBefore you leave on Fri, quick deep dive on the budget forecast at 5.30pm, Meeting Room 2. Should take 15 mins max. Chop chop. Pls revert to confirm.\n\nAlvin',
        ),
        m('Alvin Ng', 'Manager, Operations', D + 3 * H - 2, 'Pls ignore, meant for Ops only.\n\nAlvin'),
        m(
          'Priya Nair',
          'HR Business Partner',
          D + 2 * H,
          "Hi Alvin! 😊\n\nNoted with thanks. I have added Operations' badge-out times on Friday to the WFO attendance dashboard.\n\nWarm regards,\nPriya",
        ),
      ],
    },
    {
      subject: '📰 The Pantry Press: Issue #37 is here!',
      unread: true,
      emails: [
        m(
          'Corporate Comms',
          'Communications',
          4 * H + 10,
          `Hi everyone! ✨\n\nWelcome to the latest issue of The Pantry Press, your one-stop shop for everything happening across the organisation!\n\n📣 FROM THE DIRECTOR\n"As we embark on our next chapter, let's continue to **leverage** our synergies and move the needle together." (Message dictated from home.)\n\n👋 NEW FACES\nA warm welcome to ${name}, who joins Operations as an intern! Fun fact: ${name} has not been assigned a desk yet.\n\n🔦 DEPARTMENT SPOTLIGHT: FINANCE\nWe reached out to Mdm Koh for an interview. Her reply, in full: "No."\n\n🏆 BY THE NUMBERS\n• 140 desks, 224 staff\n• 37 urgent aircon adjustments\n• 1 cat, 0 approvals\n\n🐈 SENIOR MANAGER'S CORNER\nThe Senior Manager has declined to comment, and was last seen asleep on the Level 4 printer.\n\n💬 BUZZWORD OF THE MONTH: "Bandwidth"\nAs in: "I don't have the bandwidth to read this newsletter."\n\n🗓️ COMING UP\nThe new pantry opens soon. Watch this space!\n\nGot a story to share? Revert to us! We love hearing from you. 💛\n\nThe Pantry Press is printed on recycled paper and distributed by email.`,
        ),
      ],
    },
    {
      subject: 'RE: RE: RE: How do I opt out of CDAC / MBMF / SINDA?',
      unread: false,
      emails: [
        m('Kelvin Ng', 'Sales', 2 * D + 6 * H, 'Hi HR,\n\nHow do I opt out of my CDAC contribution? Asking for myself.\n\nKelvin'),
        m(
          'HR Shared Services',
          'Human Resources',
          2 * D + 5 * H,
          "Hi Kelvin,\n\nPlease fill in CDAC's Opt-Out Form and pass it to HR. It must be signed by you and by the employer, and carry the company stamp, or CDAC will treat it as invalid. Kindly note the form cannot be backdated.\n\nRegards,\nHR",
        ),
        m(
          'Benjamin Ho',
          'Strategy',
          2 * D + 5 * H - 20,
          "Hi HR,\n\nKakiAI says I could save three times as much by opting out of CDAC, MBMF and SINDA together. Please revert with the process for all three.\n\nBenjamin",
        ),
        m('HR Shared Services', 'Human Resources', 2 * D + 4 * H, 'Hi Benjamin,\n\nYou only contribute to one of them.\n\nRegards,\nHR'),
        m('Benjamin Ho', 'Strategy', 2 * D + 4 * H - 3, 'KakiAI says I contribute to all three.'),
        m(
          'HR Shared Services',
          'Human Resources',
          2 * D + 3 * H + 30,
          "Hi Kelvin,\n\nWe have received your form. Unfortunately, we are unable to stamp it at this time, as the company stamp is kept in the Senior Manager's office, and the Senior Manager is asleep on it.\n\nWe will revert once the Senior Manager moves.\n\nRegards,\nHR",
        ),
        m(
          'HR Shared Services',
          'Human Resources',
          2 * D + 3 * H,
          'Hi Kelvin,\n\nThe Senior Manager has moved. Your form has been signed, stamped and emailed to CDAC, and your contribution will stop from next month.\n\nKindly note that CDAC does not send an acknowledgement.\n\nRegards,\nHR',
        ),
        m('Kelvin Ng', 'Sales', 2 * D + 3 * H - 10, 'Noted with thanks.'),
        m('Sunny Leong', 'Sustainability Lead', 2 * D + 2 * H, "Thank you HR for emailing the form instead of posting it! 🌱 Every sheet counts!\n\nSunny"),
      ],
    },
    {
      subject: "📢 PSA: Eh! Don't Play Play – Lock Your Computer Lah! 🔒",
      unread: true,
      emails: [m('IT Support', 'IT', 3 * H + 20, "Going for kopi? Heading to the toilet? Stepping away for a quick chat?\n\nDON'T PLAY PLAY! Remember to lock your computer before you leave your workstation!\n\nJust press Windows + L. So simple, one second only!\n\nWhy leh?\n\n• 👀 Don't let any kaypoh people take a peek at your screen.\n• 🔓 Leaving your computer unlocked could lead to unauthorised access.\n• 😱 If confidential information gets exposed, it will be sibei jialat!\n• 🚨 And if things go wrong, everyone might kena honggan!\n\nRemember: Better safe than sorry!\n\nSo next time before you step away, lock your screen first, can?\n\nLock it before you leave it. Don't play play ah! 🔐\n\nIT Support")],
    },
    {
      subject: 'Bubble tea on me today! 🧋',
      unread: true,
      emails: [
        m('Kelvin Ng', 'Sales', 2 * H + 30, 'Hi all,\n\n**Bubble tea** on me today! 🧋 Just reply with your order.\n\nKelvin'),
        m('Hui Min Chan', 'Finance', 2 * H + 28, 'Thanks Kelvin!! Brown sugar milk tea, less sugar, more ice pls'),
        m('Jasmine Teo', 'Executive Assistant', 2 * H + 25, "So sweet of you Kelvin! I'll take the jasmine green tea with pearls. 💕"),
        m('Benjamin Ho', 'Strategy', 2 * H + 21, 'KakiAI recommends the cheese foam oolong. One of those, thanks!'),
        m('Kelvin Ng', 'Sales', H + 40, 'WHO DID THIS'),
      ],
    },
    {
      subject: 'ACTION REQUIRED: Complete your 15 mandatory e-learning modules',
      unread: true,
      emails: [
        m(
          'Learning & Development',
          'Human Resources',
          90,
          'Dear new joiner,\n\nPlease complete the following e-learning modules within your first week. FYNA.\n\n• Cyber Hygiene (2h)\n• PDPA Essentials (1.5h)\n• Code of Conduct (1h)\n• Anti-Bribery and Corruption (1h)\n• Fire Safety (0.5h)\n• Workplace Ergonomics: Setting Up Your Desk (1h)\n• Respect at Work (1h)\n• Synergy Fundamentals (1.5h)\n• Thinking Outside the Box (Within Guidelines) (1h)\n• Identifying Low-Hanging Fruit (0.5h)\n• Moving the Needle: Driving Impact at Scale (2h)\n• Closing the Loop: Circling Back with Purpose (0.5h)\n• Embracing an Agile Mindset (3h)\n• Time Management (6h)\n• Feedback survey (as long as it takes)\n\nTotal: 22.5 hours. Modules can only be taken on a company laptop.\n\nRegards,\nL&D Team',
        ),
      ],
    },
    {
      subject: 'Meet your onboarding buddy! 🤝',
      unread: true,
      emails: [
        m(
          'Priya Nair',
          'HR Business Partner',
          35,
          `Hi ${name}! 😊\n\nYour onboarding buddy is Haziq Rahman from Operations. Haziq will show you around, introduce you to the team and answer any questions you have. Do reach out early!\n\nWarm regards,\nPriya`,
        ),
        m('Haziq Rahman', 'Operations', 30, 'I am away on reservist (in-camp training) until further notice. For urgent matters, please contact Jun Wei.'),
      ],
    },
    {
      subject: '[HEALTHY-LIVING] Lunchtime Zumba is back! 💃',
      unread: false,
      emails: [
        m(
          'Wellness Committee',
          'HEALTHY-LIVING',
          3 * D + 3 * H,
          "Hi all! 💃\n\nLunchtime Zumba is back, every Wednesday at 12.30pm in Meeting Room 2 (we'll push the tables aside)! No experience needed, just good vibes.\n\nPlease bring your own towel.\n\nEvery session counts towards the Corporate Strides Challenge!\n\nCheers,\nWellness Committee",
        ),
        m(
          'Nur Aisyah',
          'Facilities Manager',
          2 * D + 2 * H,
          'Dear all,\n\nFollowing noise complaints from the floor below, Zumba has been relocated to the car park.\n\nPlease bring water.\n\nRegards,\nNur Aisyah\nFacilities Manager',
        ),
      ],
    },
    {
      subject: '[HEALTHY-LIVING] Mindful Lunchtime Yoga 🧘',
      unread: false,
      emails: [
        m(
          'Wellness Committee',
          'HEALTHY-LIVING',
          4 * D + H,
          'Hi all! 🧘\n\nTake a break and recharge with Mindful Lunchtime Yoga, every Friday at 12.30pm in the Training Room. Our instructor will guide you through stretches and breathing exercises to manage stress.\n\nPlease leave your laptop and phone at your desk. Be fully present!\n\nCheers,\nWellness Committee',
        ),
        m('Alvin Ng', 'Manager, Operations', 4 * D + H - 20, 'Can join on Teams? Camera off.\n\nAlvin'),
        m('Wellness Committee', 'HEALTHY-LIVING', 4 * D, "Hi Alvin,\n\nUnfortunately, yoga cannot be done on Teams. Please join us in person, and be fully present! 🧘\n\nCheers,\nWellness Committee"),
      ],
    },
    {
      subject: '[IT Helpdesk] Your ticket INC-0051234 has been resolved',
      unread: true,
      emails: [
        m('IT Helpdesk', 'Automated notification', 170, 'Your ticket has been logged.\n\nTicket: INC-0051234\nSummary: Unable to log in to TechKey\nPriority: Low\n\nTo view the progress of your ticket, please log in with TechKey.\n\nThis is a system-generated email. Please do not reply.'),
        m('Farhan Ismail', 'IT Support', 130, 'Hi,\n\nFollowing up on your ticket. Have you tried restarting your laptop?\n\nPls revert within 30 min, else the ticket will be auto-closed.\n\nRegards,\nFarhan\nIT Support'),
        m('IT Helpdesk', 'Automated notification', 100, 'Your ticket has been resolved.\n\nTicket: INC-0051234\nResolution: No response from user.\n\nTo reopen your ticket, please log in with TechKey.'),
        m('IT Helpdesk', 'Automated notification', 99, 'How did we do? Please rate your experience with ticket INC-0051234:\n\n⭐ ⭐ ⭐ ⭐ ⭐\n\nTo submit your rating, please log in with TechKey.'),
      ],
    },
    {
      subject: 'RE: Fireside Chat with our Director: Real Talk, No Filter 🔥',
      unread: false,
      emails: [
        m(
          'Michelle Goh',
          'Head of Corporate Communications',
          3 * D + 7 * H,
          "Hi everyone! 🔥\n\nJoin us for a cosy, unscripted fireside chat with our Director, Mr Ong Boon Keat, on leadership, **resilience** and the power of showing up in person.\n\nAsk him anything! Please submit your questions by Wednesday at questionnaire.gov.sg/fireside, so that we can approve them and prepare the unscripted answers.\n\nThose joining on Teams will be kept **on mute** throughout, so that the conversation can flow.\n\nMichelle",
        ),
        m('Nur Aisyah', 'Facilities Manager', 3 * D + 6 * H, 'Hi Michelle,\n\nPls note that fires are not allowed in the Training Room.\n\nRegards,\nNur Aisyah\nFacilities Manager'),
        m('Michelle Goh', 'Head of Corporate Communications', 3 * D + 6 * H - 15, "Thanks for flagging! 🙌 We'll play a video of a fireplace instead.\n\nMichelle"),
        m(
          'Michelle Goh',
          'Head of Corporate Communications',
          D + 8 * H,
          "Hi everyone! ✨\n\nThank you for your 86 questions! As 85 of them were about working from home, we have merged them into one: \"What is your favourite kopi order?\"\n\nA small update: Mr Ong will be joining us remotely.\n\nMichelle",
        ),
      ],
    },
    {
      subject: 'RE: HEAP Developer Conference: registration is now open! 🚀',
      unread: true,
      emails: [
        m(
          'HEAP Conference',
          'noreply@heap.gov.sg',
          6 * D + 5 * H,
          "Calling all builders, dreamers and digital transformers! 🚀\n\nHEAP is back, with the theme \"Agentic by Design, Human by Default\". Highlights include:\n\n• Keynote: AI Is the New AI\n• Panel: Do We Still Need Panels? (5 panellists)\n• Workshop: Vibe Coding for Policy Officers\n• Case study: How We Replaced One Form with an App (and Three Forms)\n• Exhibition: 60 booths, 59 chatbots\n\nAdmission is free. Tote bags are limited to one per person.\n\nSee you at the top of the HEAP!",
        ),
        m('Benjamin Ho', 'Strategy', 6 * D + 4 * H, 'Hi all! Strongly encourage everyone to attend, so that we can leverage the learnings across our verticals. I will be moderating the panel on panels.\n\nBenjamin'),
        m('Wei Ming Lee', 'Logistics', 6 * D + 3 * H, 'Registration is full already. It opened 4 minutes ago.'),
        m('Kelvin Ng', 'Sales', 6 * D + 2 * H, 'I got a slot. Does anyone want a tote bag? I still have 6 from last year.'),
      ],
    },
    {
      subject: 'Love working here? Tell the world on Glasswindow! 😊',
      unread: true,
      emails: [
        m(
          'Priya Nair',
          'HR Business Partner',
          5 * H + 20,
          "Hi everyone! 😊\n\nDid you know that job seekers read our reviews on Glasswindow before they apply? We are currently rated 2.1 stars, and the words most often used to describe us are \"forms\", \"Punggol\" and \"noted\".\n\nIf you love working here, please take 5 minutes to leave an honest 5-star review! Some honest phrases to get you started:\n\n• \"Great work-life balance\"\n• \"My manager replies to emails\"\n• \"The pantry is opening soon\"\n\nReviews are completely anonymous. Once you have posted yours, please send me a screenshot so that I can thank you personally.\n\nTo the author of \"**Run**\" (1 star, posted yesterday at 3.42pm from Meeting Room 2): my door is always open. 😊\n\nWarm regards,\nPriya",
        ),
      ],
    },
    {
      subject: 'RE: RE: RE: Have you downloaded OfficeMate yet? 📱',
      unread: true,
      emails: [
        m(
          'OfficeMate Team',
          'Digital Products',
          7 * D + 6 * H,
          "Hi all! 📱\n\nMeet OfficeMate, the all-in-one super app for your workday! With OfficeMate, you can:\n\n• Check whether the pantry light is on\n• View today's date\n• Earn a badge for opening OfficeMate\n\nDownload it today!\n\nOfficeMate Team",
        ),
        m('OfficeMate Team', 'Digital Products', 5 * D + 6 * H, "Hi all! 📱\n\nOnly 9 of you have downloaded OfficeMate, and 8 of us are on the OfficeMate team. Don't miss out!\n\nOfficeMate Team"),
        m('OfficeMate Team', 'Digital Products', 2 * D + 7 * H, 'Hi all! 📱\n\nGreat news! To give everyone a more seamless experience, the pantry door can now only be opened with OfficeMate.\n\nOfficeMate Team'),
        m('Mdm Koh Siew Lan', 'Senior Manager, Finance', 2 * D + 6 * H, 'Finance does not use apps.\n\nPls open the door.'),
        m('OfficeMate Team', 'Digital Products', D + 7 * H, "Hi all! 🎉\n\nOfficeMate has hit 200 downloads in a single day! Thank you for the overwhelming support. We are now shortlisted for an innovation award.\n\nOfficeMate Team"),
      ],
    },
    {
      subject: 'Reminder: pantry snacks and empty drink containers',
      unread: false,
      emails: [
        m(
          'Nur Aisyah',
          'Facilities Manager',
          D + 5 * H + 30,
          'Dear all,\n\nPantry snacks are for consumption in the office only. Please do not bring them home. Last Friday, 48 packets of biscuits were put out at 4pm. By 4.10pm there were none, and nobody was chewing.\n\nThe same applies to empty cans and bottles. Each one carries a 10-cent deposit under the Beverage Container Return Scheme (BCRS), which belongs to the company. Please leave your empties in the marked box in the pantry.\n\nRegards,\nNur Aisyah\nFacilities Manager',
        ),
        m('Kelvin Ng', 'Sales', D + 5 * H + 10, 'What if I bought the drink myself?'),
        m('Mdm Koh Siew Lan', 'Senior Manager, Finance', D + 5 * H, 'Kelvin,\n\nIf it was consumed on company premises, pls leave the can.\n\nBCRS refunds are in the budget forecast. Target is $300. We are at $4.20.\n\nMdm Koh'),
      ],
    },
    {
      subject: 'RE: RE: RE: Is the recycling actually being recycled?',
      unread: true,
      emails: [
        m('Wei Ming Lee', 'Logistics', D + 4 * H + 40, 'Hi all,\n\nI just saw the cleaner empty the blue recycling bin into the rubbish bin. Is this normal?\n\nWei Ming'),
        m('Hui Min Chan', 'Finance', D + 4 * H + 35, 'I saw this last week too!'),
        m('Jasmine Teo', 'Executive Assistant', D + 4 * H + 31, 'Same, at the lift lobby. I have been washing my yoghurt cups for 3 years 😭'),
        m('Sunny Leong', 'Sustainability Lead', D + 4 * H + 10, "Hi Nur Aisyah! 🌱 Could you help to clarify? Our recycling bins are on the cover of the Sustainability Report!\n\nSunny"),
        m('Nur Aisyah', 'Facilities Manager', D + 3 * H + 45, 'Hi Sunny,\n\nThe bin was full of half-finished bubble tea. Once the recycling is contaminated, it has to be thrown away.\n\nThe cleaner is doing the right thing. It is everyone else who is not.\n\nNur Aisyah'),
        m('Sunny Leong', 'Sustainability Lead', D + 3 * H + 20, "Thanks for clarifying! Could the cleaner empty it into the rubbish bin after office hours instead, when nobody is around? It would really help with morale. 💚\n\nSunny"),
        m('Nur Aisyah', 'Facilities Manager', D + 3 * H + 5, 'Hi Sunny,\n\nThat is not the problem.\n\nNur Aisyah'),
        m('Sunny Leong', 'Sustainability Lead', D + 2 * H + 30, "Hi everyone! 🌱 Great news! To boost our recycling efforts, we have ordered 20 more recycling bins, in a brighter shade of blue.\n\nStay green,\nSunny"),
      ],
    },
    {
      subject: 'RE: RE: RE: Goodbye and thank you! (Desmond) 👋',
      unread: false,
      emails: [
        m('Desmond Chua', 'Strategy', 5 * D + 2 * H, "Dear all,\n\nAfter 11 wonderful years, today is my last day. I came here for a job, and I leave with a family.\n\nThank you for the laughs, the lessons and the laksa. This is not goodbye, but see you again!\n\nDesmond"),
        m('Desmond Chua', 'Strategy', 4 * D + 2 * H, "Dear all,\n\nSee you again! My Exit Clearance Form needs 9 signatures, and I have 2. I am back at my desk until it is done.\n\nThank you for the farewell lunch yesterday.\n\nDesmond"),
        m('Jasmine Teo', 'Executive Assistant', 3 * D + 2 * H, "Dear all,\n\nThis is Desmond. My account has been deactivated, so I am using Jasmine's. I have 8 signatures. The last one is from Patrick, who left in March. His own form is still pending, so he should be around.\n\nHas anyone seen Patrick?\n\nDesmond"),
        m('Social Committee', 'Staff Recreation Club', D + 2 * H, "Hi all,\n\nDesmond's farewell lunch will now be held every Friday, until further notice.\n\nDesmond, we would also like to borrow back your farewell gift, as Mei Ling is leaving this week.\n\nCheers,\nSocial Committee"),
      ],
    },
    {
      subject: 'RE: RE: RE: Unveiling our bold new logo! 🎨',
      unread: true,
      emails: [
        m('Michelle Goh', 'Head of Corporate Communications', 6 * H + 50, "Hi everyone! 🎨\n\nThe wait is over! After 14 months, 3 agencies and 212 sticky notes, we are thrilled to unveil our bold new logo, side by side with the old one so that you can feel the transformation.\n\nIt's still blue, but a braver blue.\n\nMichelle"),
        m('Kelvin Ng', 'Sales', 6 * H + 44, 'Which one is the new one?'),
        m('Michelle Goh', 'Head of Corporate Communications', 6 * H + 40, "The one on the left! You can really feel the momentum. ✨\n\nMichelle"),
        m('Wei Ming Lee', 'Logistics', 6 * H + 31, 'I prefer the old one. The new one looks dated.'),
        m('Michelle Goh', 'Head of Corporate Communications', 6 * H + 15, 'So sorry everyone, the new one is on the right! 🙈\n\nMichelle'),
        m('Wei Ming Lee', 'Logistics', 6 * H + 12, 'Then I like the new one.'),
      ],
    },
    {
      subject: 'RE: RE: RE: Meeting rooms: please do not chope with tissue packets',
      unread: false,
      emails: [
        m('Nur Aisyah', 'Facilities Manager', 4 * D + 7 * H, 'Dear all,\n\nA packet of tissue on the table is not a meeting room booking. Neither is an umbrella, a lanyard or an intern.\n\nPlease book rooms through the system.\n\nRegards,\nNur Aisyah\nFacilities Manager'),
        m('Wei Ming Lee', 'Logistics', 4 * D + 6 * H + 40, 'Hi Nur Aisyah,\n\nI tried. Meeting Room 2 is booked every day until 2041 for something called "Sync (TBC)".\n\nWei Ming'),
        m('Nur Aisyah', 'Facilities Manager', 4 * D + 6 * H, 'Hi Wei Ming,\n\nI have checked. The organiser left the company in 2019.\n\nFacilities will hold a meeting to figure out how to remove the meeting series, once we can find a meeting room.\n\nNur Aisyah'),
        m('Benjamin Ho', 'Strategy', 4 * D + 5 * H, "Hi all! Sounds like we need to get the right people in a room. I have set up a workshop to deep dive into the meeting room shortage.\n\nBenjamin"),
        m('Benjamin Ho', 'Strategy', 4 * D + 3 * H, 'Hi all! The workshop on the meeting room shortage has been cancelled, as we could not get a room.\n\nBenjamin'),
        m('Kelvin Ng', 'Sales', 4 * D + 2 * H + 50, 'I can lend you my tissue packet.'),
      ],
    },
    {
      subject: 'RE: RE: Action required: new password policy 🔑',
      unread: true,
      emails: [
        m('Farhan Ismail', 'IT Support', 2 * D + 8 * H, 'Hi all,\n\nPlease change your password by tomorrow. For your security, your new password must:\n\n• have at least 20 characters\n• have uppercase and lowercase letters, numbers, symbols and 1 emoji\n• not contain any word, name, date or pattern\n• not resemble your last 24 passwords, or anyone else\'s\n• be easy to remember\n• not be written down\n\nRegards,\nFarhan\nIT Support'),
        m('Kelvin Ng', 'Sales', 2 * D + 7 * H, 'I have tried 31 times. It says my password is too similar to Hui Min\'s. How does it know??'),
        m('Hui Min Chan', 'Finance', 2 * D + 7 * H - 5, 'KELVIN'),
        m('Farhan Ismail', 'IT Support', D + 7 * H + 30, 'Hi all,\n\nIT has received a large number of password reset requests since yesterday. The new password policy has been reverted with immediate effect.\n\nRegards,\nFarhan\nIT Support'),
      ],
    },
    {
      subject: 'RE: RE: RE: Durian in the pantry fridge',
      unread: true,
      emails: [
        m('Nur Aisyah', 'Facilities Manager', 7 * H + 40, 'Dear all,\n\nThis morning, Level 3 was evacuated because of a suspected gas leak. It was a durian.\n\nWill the owner please remove it from the pantry fridge immediately. Durian is strictly prohibited in the office.\n\nRegards,\nNur Aisyah\nFacilities Manager'),
        m('Jasmine Teo', 'Executive Assistant', 7 * H + 30, 'Hi all,\n\nIt has reached the aircon. 😷 Please own up!'),
        m('Kelvin Ng', 'Sales', 7 * H + 22, 'Not me. But is it Mao Shan Wang?'),
        m('Nur Aisyah', 'Facilities Manager', 7 * H, 'Dear all,\n\nNobody has come forward. I will be checking the CCTV, and strict action will be taken against whoever is responsible.\n\nRegards,\nNur Aisyah\nFacilities Manager'),
        m('Ong Boon Keat', 'Director', 6 * H + 35, 'Mine. Pls keep it chilled.\n\nOng Boon Keat\nDirector\n\nSent from my phone'),
        m('Nur Aisyah', 'Facilities Manager', 6 * H + 34, 'Dear all,\n\nPlease be careful when opening the pantry fridge, so as not to disturb the durian.\n\nThank you for your cooperation.\n\nRegards,\nNur Aisyah\nFacilities Manager'),
      ],
    },

    // ── Department vs department ────────────────────────────────────────────
    {
      subject: 'CORRECTION (3): [subject removed on the advice of Legal]',
      unread: true,
      emails: [
        m('Michelle Goh', 'Head of Corporate Communications', 2 * D + 7 * H, 'Hi everyone! ✨\n\nOur new pantry opens next week! Come by for free coffee with your colleagues! ☕\n\nMichelle'),
        m('Grace Teo', 'Legal Counsel', 2 * D + 6 * H, 'Dear all,\n\nPlease disregard the email above, which was not cleared by Legal. "Next week" is a commitment, and "free" is a representation.\n\nMichelle, please reissue it with the following: "Opening date is indicative only. Coffee is subject to availability."\n\nBest regards,\nGrace Teo\nLegal Counsel'),
        m('Michelle Goh', 'Head of Corporate Communications', 2 * D + 5 * H + 40, 'Hi everyone! ✨ Take two!\n\nOur new pantry opens next week! Come by for free coffee with your colleagues! ☕\n\nOpening date is indicative only. Coffee is subject to availability.\n\nMichelle'),
        m('Grace Teo', 'Legal Counsel', 2 * D + 5 * H, 'Dear all,\n\nPlease also disregard the corrected email. "Come by" may be read as an instruction to leave one\'s desk, and "colleagues" does not make clear whether the office cat is included.\n\nMichelle, please add: "Attendance is voluntary. No person or cat shall be prejudiced by not attending. Coffee may be hot."\n\nBest regards,\nGrace Teo\nLegal Counsel'),
        m('Michelle Goh', 'Head of Corporate Communications', 2 * D + 4 * H + 30, 'Thanks Grace! It\'s getting a tiny bit long. 😅 Could we trim something?\n\nMichelle'),
        m('Grace Teo', 'Legal Counsel', 2 * D + 4 * H, 'Dear Michelle,\n\nCertainly. Please remove the announcement, including from the subject line, as that is where most of the risk is.\n\nBest regards,\nGrace Teo\nLegal Counsel'),
        m('Michelle Goh', 'Head of Corporate Communications', 2 * D + 3 * H, 'Hi everyone! ✨\n\nOpening date is indicative only. Coffee is subject to availability. Attendance is voluntary. No person or cat shall be prejudiced by not attending. Coffee may be hot.\n\nSee you there! (Not a commitment.)\n\nMichelle'),
      ],
    },
    {
      subject: 'RE: RE: RE: RE: Everyone back in the office on Monday! 😊',
      unread: true,
      emails: [
        m('Priya Nair', 'HR Business Partner', D + 8 * H, "Hi everyone! 😊\n\nWe can't wait to see all 224 of you in the office on Monday! Attendance will be taken.\n\nWarm regards,\nPriya"),
        m('Nur Aisyah', 'Facilities Manager', D + 7 * H + 30, 'Hi Priya,\n\nWe have 140 desks.\n\nNur Aisyah'),
        m('Priya Nair', 'HR Business Partner', D + 7 * H, 'Hi everyone! 😊\n\nWe are excited to launch Desk Buddies, our new desk-sharing teambuilding initiative! You will be paired with a colleague from another department, and share one desk, one monitor and many laughs.\n\nWarm regards,\nPriya'),
        m('Nur Aisyah', 'Facilities Manager', D + 6 * H + 30, 'Hi Priya,\n\nWe also only have 120 chairs.\n\nNur Aisyah'),
        m('Priya Nair', 'HR Business Partner', D + 6 * H, 'Hi everyone! 😊\n\nDesk Buddies is now also a wellness initiative! Studies show that sitting is bad for you, so one buddy in each pair will enjoy the health benefits of standing. Please swap at lunchtime.\n\nWarm regards,\nPriya'),
        m('Nur Aisyah', 'Facilities Manager', D + 5 * H + 40, 'Hi Priya,\n\nThe fire safety limit for our floors is 180 people.\n\nNur Aisyah'),
        m('Priya Nair', 'HR Business Partner', D + 5 * H + 15, 'Hi Nur Aisyah! 😊\n\nThank you for flagging. That is a very helpful number. I will share it with the Restructuring Committee.\n\nWarm regards,\nPriya'),
      ],
    },
    {
      subject: 'RE: RE: RE: Service disruption: all systems (RESOLVED)',
      unread: true,
      emails: [
        m('Farhan Ismail', 'IT Support', 9 * H, 'Hi all,\n\nEmail, the shared drive and TechKey were down from 7pm yesterday until 8.30am today. We are investigating the cause.\n\nRegards,\nFarhan\nIT Support'),
        m('Sunny Leong', 'Sustainability Lead', 8 * H + 45, "Oh no, so sorry to hear that, Farhan! On a brighter note, last night was our first Lights Out Night! 🌱 I went round and switched off 63 idle machines.\n\nSunny"),
        m('Farhan Ismail', 'IT Support', 8 * H + 43, 'Hi Sunny,\n\nWas one of them in the server room?\n\nFarhan'),
        m('Sunny Leong', 'Sustainability Lead', 8 * H + 30, 'Yes! The big one! It was on all night with nobody using it. 😱\n\nSunny'),
        m('Farhan Ismail', 'IT Support', 8 * H + 28, 'Hi Sunny,\n\nThat was the server. Everybody was using it.\n\nThere is a sign on it that says DO NOT SWITCH OFF.\n\nFarhan'),
        m('Sunny Leong', 'Sustainability Lead', 8 * H + 10, "I saw! I took the sign down, as it was laminated. Laminated paper can't be recycled. 💚\n\nSunny"),
        m('Farhan Ismail', 'IT Support', 8 * H, 'Hi all,\n\nThe server room is now locked.\n\nRegards,\nFarhan\nIT Support'),
        m('Sunny Leong', 'Sustainability Lead', 7 * H + 20, "Hi everyone! 🌱 Amazing news! Our electricity usage last night was the lowest on record, and nobody printed a single page this morning!\n\nShall we make Lights Out Night a weekly thing?\n\nStay green,\nSunny"),
      ],
    },
    // ── For the interns ─────────────────────────────────────────────────────
    {
      subject: 'Intern Vibe Check ✨ (no cap)',
      unread: true,
      emails: [
        m(
          'Priya Nair',
          'HR Business Partner',
          55,
          "Hey besties!! ✨💅\n\nJust a lil vibe check for all our interns! HR is lowkey obsessed with you all, fr fr. 😊\n\nYour Intern Welcome Lunch is happening this Thursday, 12.30pm, in the Training Room. The catering is gonna be bussin, no cap. Attendance is mandatory (it's giving compulsory 💀), so pls don't ghost us.\n\nSome quick tips to slay your internship:\n• Understand the assignment (all assignments are on QuestionnaireSG)\n• Main character energy only, but pls don't skip the chain of command\n• Touch grass (the pantry's plastic plant counts)\n• If you're delulu about getting a return offer, that's valid. We love a dreamer 💖\n\nAt the end of your internship, we'll ask you to rate your vibes in our End-of-Internship Survey. Responses are anonymous and will be shared with your manager. Periodt.\n\nAny questions? Slide into our DMs (pls email HR Shared Services, quoting your staff ID and ref. INT-VIBES). We'll revert ASAP, which is about 5 to 7 working days.\n\nStay slay,\nPriya Nair (she/her) ✨\nHR Business Partner & your HR bestie\n\nP.S. Can someone pls tell us what rizz means. Asking for HR. Pls revert.",
        ),
      ],
    },

    // ── InauguralDate (FirstDate, the public service's matchmaking pilot) ───
    {
      subject: 'InauguralDate: your match is ready! 💘',
      unread: true,
      emails: [
        m(
          'InauguralDate',
          'noreply@inauguraldate.sg',
          2 * H + 45,
          "Hi KopiLover88! 💘\n\nNo swiping, no photos: just one carefully chosen match. And to keep things comfortable, we never match you with a colleague from your own organisation.\n\nYour match: \"SunnySpot\"\nWorks in: your building\nEnjoys: naps, warm places, the Level 4 printer tray\n\nYour first date is on us! Simply submit a claim with the original receipt.\n\nInauguralDate. Let us make the first move.",
        ),
      ],
    },
    {
      subject: 'InauguralDate Lunch Mixer: speed networking for young professionals ☕',
      unread: false,
      emails: [
        m(
          'Social Committee',
          'Staff Recreation Club',
          3 * D + 5 * H,
          "Hi all,\n\nSingle? Ready to mingle? We've teamed up with InauguralDate for a lunchtime mixer in the Training Room this Friday at 12.30pm. Limited to 20 pax, so please bring your own lunch.\n\nHR has kindly asked for a list of attendees.\n\nCheers,\nSocial Committee",
        ),
      ],
    },
  ];
}

/** How many filler threads a run's inbox shows. */
export const INBOX_SIZE = 16;

/** A filler thread as the mail client shows it: times as the client writes them. */
export interface InboxThread {
  subject: string;
  emails: { from: string; role: string; body: string; time: string }[];
  unread: boolean;
}

/** A random inbox: every `always` thread, then random threads to fill INBOX_SIZE. Newest first. */
export function pickInbox(rng: Rng, name: string, now = new Date(), size = INBOX_SIZE): InboxThread[] {
  const pool = fillerPool(name);
  const picked = pool.filter((t) => t.always);
  const rest = pool.filter((t) => !t.always);
  // Taking each pick out of `rest` means no thread shows twice.
  while (picked.length < size && rest.length) picked.push(...rest.splice(rng.int(0, rest.length - 1), 1));
  const last = (t: FillerThread): number => t.emails[t.emails.length - 1].ago;
  return picked
    .sort((a, b) => last(a) - last(b))
    .map((t) => ({
      subject: t.subject,
      unread: t.unread,
      emails: t.emails.map((e) => ({ from: e.from, role: e.role, body: e.body, time: when(new Date(now.getTime() - e.ago * 60_000), now) })),
    }));
}

/** A day's date in Singapore, as YYYY-MM-DD. */
function sgDay(d: Date): string {
  return d.toLocaleDateString('en-CA', { timeZone: TZ });
}

/** How an email client dates an email: the time today, "Yesterday", the weekday this week, else the date. */
export function when(d: Date, now = new Date()): string {
  const days = Math.round((Date.parse(sgDay(now)) - Date.parse(sgDay(d))) / 86_400_000);
  if (days <= 0) return sgTime(d);
  if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString('en-SG', { weekday: 'short', timeZone: TZ });
  return d.toLocaleDateString('en-SG', { day: 'numeric', month: 'short', timeZone: TZ });
}
