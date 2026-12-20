import type { ItemId } from '../run';
import { file, type DeptThread } from './types';

/** HR: how it signs off, and its four exchanges for each item. */

export const SIGN_OFF = 'Warmest regards,\nPriya';

export const THREADS: Record<ItemId, DeptThread> = {
  ribbon: {
    steps: [
      {
        reply:
          'How exciting! A new pantry is such a lovely way to bring people together. 😊\n\n' +
          'As the opening is a staff event, could you submit an Event Registration Form (ERF), with the list of confirmed attendees? Form attached. ' +
          'It would really help HR with planning, especially with everything coming up next year.',
        replyAttach: [file('ERF_Event_Registration_Form_v3.docx', '72 KB')],
      },
      {
        you:
          'Thank you so much for your kind reply! Please find attached the completed ERF, together with the list of confirmed attendees. ' +
          'So far, 23 (twenty-three) colleagues have said they will come, and I expect a few more once they hear there will be coffee.',
        youAttach: [file('ERF_Pantry_Opening.pdf', '98 KB'), file('Pantry_Opening_Attendees.xlsx', '17 KB')],
        reply:
          'Thank you! Just one thing: Section D, "Expected time away from desk", needs to be filled in for each attendee. ' +
          'We like to keep track of these things. 😊',
      },
      {
        you:
          'My apologies for missing Section D. I have filled it in as 10 (ten) minutes for each attendee, which includes the speech, the ribbon-cutting and one coffee. ' +
          'The updated form is attached.',
        youAttach: [file('ERF_Pantry_Opening_v2.pdf', '99 KB')],
        reply:
          'Perfect, thank you! Could you also share a list of the most frequent users of the old pantry? ' +
          'We would love to understand who has the most time for breaks. It is just for our engagement data, of course. 😊',
      },
      {
        you:
          'Of course! The old pantry does not keep a record of who uses it, so I sat in it this afternoon and noted down everyone who came in, ' +
          'and how long they stayed. The list is attached. I have sorted it by total time, so the most frequent users are at the top.\n\n' +
          'I hope this helps with the engagement data. Several of them said they were looking forward to the new pantry.',
        youAttach: [file('Old_Pantry_Frequent_Users.xlsx', '21 KB')],
        reply:
          'This is perfect, thank you! I have forwarded it to the Restructuring Committee. 😊\n\n' +
          'Approved! Do let them know to enjoy the new pantry while they can.',
      },
    ],
  },
  stamp: {
    steps: [
      {
        reply:
          'Oh no, I am so sorry to hear about your colleague in Finance! His wellbeing is our top priority. 😊\n\n' +
          'Could you let me know his name, and how long he is expected to be unable to write? Just so HR can support him.',
      },
      {
        you:
          'Thank you so much for your concern. His name is on the medical certificate in the trail below. ' +
          'The doctor has given him two weeks of light duties, and he is in good spirits, though his left-handed approvals are still hard to read.',
        reply: 'Thank you! I am so glad he is recovering. I will make sure his "reduced capacity" is noted ahead of the restructuring. 😊',
      },
      {
        you:
          'Thank you, but I wanted to clarify that, with the new stamp, his capacity will not be reduced at all. ' +
          'In fact, I estimate he will approve more forms than ever: about 300 an hour with the stamp, compared with 40 by hand and 6 with his left hand. ' +
          'The estimate is attached.',
        youAttach: [file('Approval_Throughput_Estimate.xlsx', '22 KB')],
        reply: 'Wonderful! So with the stamp, one person could do the work of seven? Just so I understand, how many approvers would Finance need, then? 😊',
      },
      {
        you:
          'Only one, I believe! Finance currently has seven approvers, and at 300 forms an hour, he could handle all of their approvals on his own, ' +
          'with time to spare. I have attached a breakdown by approver.\n\n' +
          'I hope this is reassuring. With the new stamp, nobody in Finance will need to worry about their writing hand again.',
        youAttach: [file('Finance_Approvals_by_Approver.xlsx', '26 KB')],
        reply:
          'This is so reassuring, thank you! I have shared your breakdown with the Restructuring Committee. 😊\n\nApproved!',
      },
    ],
  },
  stickers: {
    steps: [
      {
        reply:
          'Thank you for reaching out! At HR, we care deeply about wellbeing, and a culture of urgency can drive burnout, which goes against our wellbeing policy.\n\n' +
          'Could you share a list of who uses the most stickers? We would love to reach out to them. 😊',
      },
      {
        you:
          'Thank you for looking out for us. Operations does not keep a formal record, but most of our URGENT stickers go on requests to Facilities, ' +
          'so I counted the ones on this year\'s requests. The results are attached. Most of them seem to have been used by my manager, Alvin.',
        youAttach: [file('URGENT_Sticker_Count_Ops.xlsx', '15 KB')],
        reply: 'Thank you! It sounds like Alvin is under a lot of pressure. Could you also share a breakdown by month?',
      },
      {
        you:
          'Of course. The monthly breakdown is attached. Usage is low for most of the year, with a sharp rise from April to June. ' +
          'I think that may be because those are the hottest months, and most of the requests are about the aircon in his office.',
        youAttach: [file('URGENT_Sticker_Count_Ops_Monthly.xlsx', '18 KB')],
        reply: 'This is so helpful. I have noted it for the restructuring. 😊 Could you also confirm that none of the stickers will be used on anything to do with HR?',
      },
      {
        you:
          'I can confirm that. I have also suggested to Alvin that we keep the stickers for things that really are urgent, ' +
          'and I have put a note in the pack to remind everyone to take a short break before using one.',
        reply: 'Love that! Approved. Remember: nothing is so urgent that it can\'t wait for a wellbeing break. 😊',
      },
    ],
  },
  poster: {
    steps: [
      {
        reply:
          'Love this, and so perfect for Engagement Month! 😊 I just worry that "TEAMWORK" on its own might send the wrong message about working hours.\n\n' +
          'Could we make it "TEAMWORK-LIFE BALANCE"?',
      },
      {
        you:
          'Thank you for the suggestion, and I completely agree that balance is important. ' +
          'I have asked the vendor to update the wording, and their updated mock-up is attached. The poster now reads "TEAMWORK-LIFE BALANCE", ' +
          'over the same background image of four rowers at sunset.',
        youAttach: [file('Poster_Mockup_Teamwork-Life_Balance_v2.pdf', '2.2 MB')],
        reply: 'Perfect! Could we also add "with less" to the end of the subtitle?',
      },
      {
        you:
          'Of course. The subtitle now reads "Together, everyone achieves more with less", and the vendor\'s updated mock-up is attached.',
        youAttach: [file('Poster_Mockup_Teamwork-Life_Balance_v3.pdf', '2.2 MB')],
        reply:
          'Lovely! One last thing: could the poster go on the pantry wall that faces Meeting Room 3B, where HR holds its one-on-ones? ' +
          'It would be so helpful to be able to point to it during our conversations. 😊',
      },
      {
        you:
          'Of course! I had planned to put it above the coffee machine, but I am very happy for it to go wherever it will do the most good. ' +
          'I have checked, and the wall facing Meeting Room 3B can be seen clearly through the glass, even from the far end of the table.',
        reply: 'Perfect. That\'s the end with the box of tissues. 😊\n\nApproved!',
      },
    ],
  },
  toner: {
    steps: [
      {
        reply:
          'I love that Operations will now walk up a floor to print! 😊 Every step counts. ' +
          'Our company is currently 47th of 52 in the corporate step challenge, and HR is always looking for ways to move up.',
      },
      {
        you:
          'Thank you so much! I am glad it can help. I should mention that it is only one floor, and I counted about 40 (forty) steps from my desk to the Level 4 printer, ' +
          'so I am not sure it will make much difference.',
        reply:
          'Every step counts! 😊 Wait, did you count them yourself? You must not have a step tracker yet, since you\'re new. ' +
          'Please collect yours from the HR office on Level 7 and start racking up steps! (Take the stairs.)',
      },
      {
        you:
          'Thank you! I have collected my step tracker, and took the stairs as suggested. ' +
          'It recorded 212 (two hundred and twelve) steps on the way back to my desk.',
        reply:
          'Love it!! That has given us an idea: if every department printed on the floor furthest from it, the whole company would walk more. ' +
          'Could you find out how many steps it is from each department to each printer in the building?',
      },
      {
        you:
          'Of course! I walked from every department to every printer in the building, and the step counts are attached. ' +
          'It came to 14,200 (fourteen thousand two hundred) steps in total, which I believe is a personal best.',
        youAttach: [file('Department_to_Printer_Step_Counts.xlsx', '54 KB')],
        reply:
          'Amazing!! 🎉 Approved. ' +
          'The printer idea is still under consideration, but in the meantime, I have nominated you as Operations\' Step Champion for next year\'s challenge!',
      },
    ],
  },
};
