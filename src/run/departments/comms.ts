import type { ItemId } from '../run';
import { file, type DeptThread } from './types';

/** Corporate Communications: how it signs off, and its four exchanges for each item. */

export const SIGN_OFF = 'Cheers!\nMichelle';

export const THREADS: Record<ItemId, DeptThread> = {
  ribbon: {
    steps: [
      {
        reply:
          'LOVE this!! A new pantry is exactly the kind of story our people want to see. ' +
          'We\'d love to send a camera crew to the opening for our company culture series, "Spaces That Bring Us Together"! Could you share the run-of-show?',
      },
      {
        you:
          'Thank you so much for your enthusiasm! The run-of-show is attached. In short, Alvin will say a few words, cut the ribbon, and then everyone will have coffee. ' +
          'I estimate it will take about a minute.',
        youAttach: [file('Pantry_Opening_Run-of-Show.docx', '28 KB')],
        reply:
          'A minute isn\'t content, though! 😅 We\'ll need a few angles, some b-roll of the coffee machine, and testimonials from colleagues about what the new pantry means to them. ' +
          'Could you collect five?',
      },
      {
        you:
          'Of course. Please find attached five testimonials from colleagues in Operations. Highlights include "It has a sink", "I look forward to it", ' +
          'and "The old one was fine, but this one is new."',
        youAttach: [file('Pantry_Testimonials.docx', '31 KB')],
        reply: 'Authentic!! Last thing: the ribbon needs to be long enough for a wide shot. How long is one roll?',
      },
      {
        you:
          'According to Vendor B\'s quotation (see trail below), one roll is 10 metres, which should span the whole pantry entrance with plenty to spare. ' +
          'I have also borrowed a large pair of scissors from the stationery cupboard, so it looks good on camera.',
        reply: 'Approved!!! See you at the opening. 🎬',
      },
    ],
  },
  stamp: {
    steps: [
      {
        reply:
          'Love the energy! 😊 Just one small thing: "APPROVED" in all caps feels a little intimidating. It reads like shouting.\n\n' +
          'Could we change the stamp to "Approved with thanks"? It\'s much more on brand.',
      },
      {
        you:
          'Thank you for the suggestion, and I agree that it is much friendlier. I have asked the vendor for a mock-up of the stamp reading "Approved with thanks", ' +
          'and it is attached. It fits on two lines, in the same size as the old stamp.',
        youAttach: [file('Stamp_Mockup_Approved_With_Thanks.pdf', '140 KB')],
        reply: 'Amazing! Could it also have a little smiley face at the end? 😊',
      },
      {
        you:
          'Of course. The vendor has added a smiley face after "thanks", where the V used to be on the old stamp. The updated mock-up is attached.',
        youAttach: [file('Stamp_Mockup_Approved_With_Thanks_v2.pdf', '142 KB')],
        reply:
          'Perfect!! As the stamp will be seen on every approved form, it counts as a brand asset. ' +
          'Could you fill in a Brand Asset Request Form? Form attached. It\'s just so we can keep everything consistent!',
        replyAttach: [file('Brand_Asset_Request_Form_v5.docx', '96 KB')],
      },
      {
        you:
          'Thank you for sending the form. The completed Brand Asset Request Form is attached, with both mock-ups. ' +
          'Under "Tone of voice", I have written "Warm, but still an approval". I hope that is the right level of detail.',
        youAttach: [file('Brand_Asset_Request_Approval_Stamp.pdf', '118 KB')],
        reply: 'Approved with thanks! 😊',
      },
    ],
  },
  stickers: {
    steps: [
      {
        reply:
          'Love that you\'re thinking about how we flag priorities! 😊 But "URGENT" in all caps breaks our tone-of-voice guide. ' +
          'We\'re a warm, human brand! Could we go with something softer, like "Time-sensitive"?',
      },
      {
        you:
          'What a lovely idea! I have been thinking about how to make it even warmer, and I wondered about "Time-sensitive, but no pressure". ' +
          'A mock-up is attached. I hope it captures the tone you had in mind.',
        youAttach: [file('Sticker_Mockup_Time-Sensitive_v1.pdf', '140 KB')],
        reply: 'Yes!! So much friendlier. Could we add "whenever you\'re ready"?',
      },
      {
        you:
          'Of course! I have added it, and taken the liberty of adding a thank-you as well, as it felt a little abrupt without one. ' +
          'The sticker now reads: "Time-sensitive, but no pressure, whenever you\'re ready, and thank you so much for your time 😊". ' +
          'The updated mock-up is attached.',
        youAttach: [file('Sticker_Mockup_Time-Sensitive_v2.pdf', '142 KB')],
        reply: 'Love it! Although, reading it again, I\'m not sure anyone would know it\'s urgent?',
      },
      {
        you:
          'That is a very good point, and I am sorry I did not think of it sooner. I have just re-read the Urgency Rationalisation Framework, ' +
          'and a document is only treated as urgent if it is marked with the word "urgent". So I am afraid the sticker will have to say "urgent" somewhere.\n\n' +
          'Would it help to add "(urgent)" at the end? It would keep all the warmth, and I would be happy to ask for another mock-up.',
        reply: 'You know what, let\'s just go with "Urgent". No caps. Approved!!',
      },
    ],
  },
  poster: {
    steps: [
      {
        reply:
          'TEAMWORK, love it!! Could we add a QR code that links to a QuestionnaireSG feedback form? ' +
          'It would be so great to see how the poster lands with our people.',
      },
      {
        you:
          'Thank you for the suggestion! I have created a feedback form on QuestionnaireSG, and added a QR code to the bottom of the poster. A mock-up is attached. ' +
          'The form currently has one question: "What do you think of the poster?"',
        youAttach: [file('Poster_Mockup_QR_v1.pdf', '2.2 MB')],
        reply: 'Great start! Could we add a few more? "How did the poster make you feel?", "Would you recommend the poster to a colleague?", that kind of thing. 12 should do it!',
      },
      {
        you:
          'I have added the questions, and the form now has 12 (twelve). As with Procurement\'s form, all fields are mandatory, including the optional ones. ' +
          'The updated form is attached.',
        youAttach: [file('QuestionnaireSG_Poster_Feedback_v2.pdf', '120 KB')],
        reply:
          'Perfect!! Last thing: once the poster is up, could you send us some photos of colleagues with it? ' +
          'Candid but posed, ideally scanning the QR code!',
      },
      {
        you:
          'Of course! As soon as the poster is up, I will take some photos of colleagues scanning the QR code, and send them to you. ' +
          'I have already asked four colleagues in Operations, and they have kindly agreed to look candid.',
        reply: 'Approved!! This is what TEAMWORK looks like. 🙌',
      },
    ],
  },
  toner: {
    steps: [
      {
        reply:
          'Ooh, a change that affects the whole floor! 📣 That needs proper change comms. ' +
          'Could you draft a short announcement letting Level 3 know to print on Level 4 for now?',
      },
      {
        you:
          'Of course! The draft is attached. It reads: "The Level 3 printer is out of toner. Please print on Level 4 until further notice."',
        youAttach: [file('Announcement_L3_Printer_DRAFT.docx', '18 KB')],
        reply:
          'Love the clarity! Could we soften it a little? "Out of toner" feels a bit negative. Maybe frame it as a journey? ' +
          'And we\'ll need an FAQ, people will have questions!',
      },
      {
        you:
          'Thank you for the feedback! The revised announcement, "A New Chapter for Printing on Level 3", and the FAQ are attached. ' +
          'The FAQ has two questions so far: "Why can\'t I print on Level 3?" (it is out of toner), and "When will it be back?" (when the toner arrives).',
        youAttach: [file('Announcement_L3_Printer_v2.docx', '19 KB'), file('L3_Printer_FAQ.docx', '16 KB')],
        reply: 'Perfect!! Last thing: could you put up a printed copy beside the Level 3 printer, so people see it at the point of need?',
      },
      {
        you:
          'Done! I printed it on Level 4, since the Level 3 printer is out of toner, and put it up beside the Level 3 printer.',
        reply:
          'Amazing!! Approved. 🖨️ Could you put one up beside the Level 4 printer too? ' +
          'People there will be wondering why everyone from Level 3 is visiting.',
      },
    ],
  },
};
