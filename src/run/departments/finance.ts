import type { ItemId } from '../run';
import { file, type DeptThread } from './types';

/** Finance: how it signs off, and its four exchanges for each item. */

export const SIGN_OFF = 'Rgds,\nKoh SL';

export const THREADS: Record<ItemId, DeptThread> = {
  // GUESS: the write-off form hook was not marked chosen.
  ribbon: {
    steps: [
      {
        reply:
          'Noted. Cutting the ribbon in two constitutes disposal of an asset. ' +
          'Pls submit Asset Write-Off Form (AWF-2) before the ceremony. Form attached.',
        replyAttach: [file('AWF-2_Asset_Write-Off_Form_v4.docx', '88 KB')],
      },
      {
        you:
          'Thank you for your quick reply, and for sending the form. I had not realised that cutting a ribbon was a disposal, and I am glad you caught it before the ceremony.\n\n' +
          'Please find attached the completed AWF-2. Under "Reason for disposal", I have written "Ceremonial cutting (opening of new pantry)". ' +
          'I hope that is the right level of detail, and I am happy to elaborate if it is not.',
        youAttach: [file('AWF-2_Red_Ribbon_1_Roll.pdf', '104 KB')],
        reply: 'Section C incomplete. Write-off value and date of disposal cannot be blank.',
      },
      {
        you:
          'My apologies for the oversight. I left Section C blank because the ribbon has not been bought yet, and I was not sure what to put.\n\n' +
          'I have now filled in the write-off value as $4.20, the price on the quotation from Vendor B (see trail below), ' +
          'and the date of disposal as the day of the opening. The updated form is attached.',
        youAttach: [file('AWF-2_Red_Ribbon_1_Roll_v2.pdf', '106 KB')],
        reply:
          'Form is in order. However, Finance will not process write-offs for Operations until Alvin submits his budget forecast. Due July.',
      },
      {
        you:
          'Thank you for letting me know, and please accept my apologies on behalf of Operations. ' +
          'I sat down with Alvin this afternoon, and we went through the forecast together. It is attached, and Alvin has asked me to pass on his apologies for the delay.',
        youAttach: [file('Ops_Budget_Forecast_FY2027.xlsx', '412 KB')],
        reply: 'Received. Approved.\n\nFirst thing I have received from Operations since July.',
      },
    ],
  },
  stamp: {
    steps: [
      {
        reply:
          'Noted. Operations\' budget forecast was due in July. It has not been received.\n\n' +
          'Finance does not approve requests from departments with outstanding submissions.',
      },
      {
        you:
          'Thank you for letting me know, and please accept my apologies on behalf of Operations. I had no idea the forecast was outstanding.\n\n' +
          'I have spoken to Alvin, and he has confirmed in writing that the budget forecast will be submitted by this Friday. His reply is attached. ' +
          'I have also added a reminder to his calendar, and I will follow up with him in person on Thursday.',
        youAttach: [file('RE_Budget_Forecast_Alvin.msg', '24 KB')],
        reply: 'Friday. Noted.\n\nPls state the GL code for the stamp.',
      },
      {
        you:
          'Thank you! The GL code is 6120 (Office Supplies). I checked it against the chart of accounts, and I believe stamps fall under it, ' +
          'together with ink pads and staplers. Please do let me know if I have got it wrong.',
        reply: 'APPRO ED',
        bare: true,
      },
      {
        you:
          'Thank you so much for your prompt reply, and for your patience with my request. I must say I appreciated the reference to the current stamp. ' +
          'It gave me a much-needed laugh on my first day, and I see what you did there!\n\n' +
          'That said, I am afraid I will need a proper approval for the records. As I understand it, Procurement requires written approval from each stakeholder department. ' +
          'I would not want "APPRO ED" to be mistaken for an impression of the worn-out stamp, which I understand Finance no longer accepts, and I would hate for the request to be sent back on a technicality.\n\n' +
          'Would you be so kind as to reply with "APPROVED" in full, including the V?',
        reply: 'APPROVED.\n\nThe V in "APPROVED" stands for Velocity.\n\nForecast by Friday.',
      },
    ],
  },
  stickers: {
    steps: [
      {
        reply:
          'Noted. Operations has 3 (three) overdue submissions: budget forecast (due July), Q2 claims, annual asset count. ' +
          'Finance will not approve requests from Operations until these are received.',
      },
      {
        you:
          'Thank you for letting me know, and please accept my apologies on behalf of Operations. I have raised the 3 (three) submissions with Alvin. ' +
          'He has explained that he intends to mark them URGENT, so that they are expedited, and that he is waiting for the stickers to arrive before he does so.\n\n' +
          'I hope this helps to explain the delay.',
        reply: 'Overdue items are by definition urgent. They do not need a sticker.',
      },
      {
        you:
          'Thank you for the clarification, and I completely agree. However, my understanding of the Urgency Rationalisation Framework is that nothing may be treated as urgent unless it is marked URGENT. ' +
          'Without a sticker, the 3 (three) submissions would join the regular queue, which Procurement estimates at 6 to 8 weeks.\n\n' +
          'In other words, I believe Alvin needs the URGENT stickers to expedite exactly the documents Finance is waiting for.',
        reply: '...\n\nFine. Pls submit a Late Submission Apology Form (LSAF) for each of the 3 (three) submissions. Form attached.',
        replyAttach: [file('LSAF_Late_Submission_Apology_Form.docx', '61 KB')],
      },
      {
        you:
          'Thank you very much for your understanding. The 3 (three) completed LSAFs are attached, one for each submission, and Alvin has signed all of them. ' +
          'Under "Reason for late submission", he has written "Awaiting URGENT stickers".\n\n' +
          'I have also added my own apology in the comments box, as I felt one apology per form might not be enough.',
        youAttach: [
          file('LSAF_Budget_Forecast.pdf', '54 KB'),
          file('LSAF_Q2_Claims.pdf', '53 KB'),
          file('LSAF_Annual_Asset_Count.pdf', '53 KB'),
        ],
        reply: 'Apologies noted.\n\nApproved.',
      },
    ],
  },
  // GUESS: the fixed asset register hook was not marked chosen.
  poster: {
    steps: [
      {
        reply:
          'Noted. Posters are wall assets. Wall assets are capitalised. ' +
          'Pls register the poster on the Fixed Asset Register (FAR) and provide a depreciation schedule.',
      },
      {
        you:
          'Thank you for your reply. I have started the FAR entry, and I would just like to check one thing before I prepare the depreciation schedule. ' +
          'Is there a standard useful life for a poster? I could not find one in the policy, and I did not want to make an assumption.',
        reply: '5 years. Straight line.',
      },
      {
        you:
          'Thank you! Please find attached the depreciation schedule. At $4.20 (Vendor B\'s quotation, see trail below), the poster depreciates by $0.84 a year, ' +
          'and will be fully depreciated at the end of Engagement Month in five years\' time. ' +
          'I have also included a column for impairment, in case the poster is damaged, though I very much hope it will not be.',
        youAttach: [file('Depreciation_Schedule_TEAMWORK_Poster.xlsx', '36 KB')],
        reply: 'Every asset on the FAR needs a custodian. Operations does not have a custodian of wall assets.',
      },
      {
        you:
          'Thank you for pointing this out. As Procurement may have mentioned (see trail below), I have set up the Workplace Aesthetics (Interim) Committee to take ownership of wall assets. ' +
          'The committee would be glad to act as the poster\'s custodian. As its chair, secretary and only member, I can confirm that the committee has approved this unanimously.',
        reply: 'Approved.',
      },
    ],
  },
  toner: {
    steps: [
      {
        reply:
          'Noted. The Level 4 printer is charged to cost centre 4410. Operations is 3310. ' +
          'Pls submit a Cost Centre Transfer Request (CCTR). Hard copy. Finance forms are not on QuestionnaireSG yet.',
      },
      {
        you:
          'Thank you for explaining, and apologies for not checking the cost centre beforehand. I have completed the CCTR, and left the hard copy in your tray this morning. ' +
          'A scan is attached for your reference.',
        youAttach: [file('CCTR_3310_to_4410_scan.pdf', '640 KB')],
        reply: 'Received. Also need Inter-Departmental Charge Authorisation (IDCA). Hard copy.',
      },
      {
        you:
          'Thank you for confirming receipt. I have completed the IDCA as well, and it is now in your tray, on top of the CCTR. A scan is attached.\n\n' +
          'If it is not too much trouble, could you let me know whether any other forms will be needed? I would be happy to do them all at once.',
        youAttach: [file('IDCA_Toner_L4_scan.pdf', '702 KB')],
        reply: 'Budget Reallocation Form (BRF). Hard copy. That is all.',
      },
      {
        you:
          'Thank you very much. The BRF is in your tray, together with the other two forms. A scan is attached.\n\n' +
          'As the Level 3 printer is out of toner, I have filled in all three forms by hand. I hope my handwriting is legible, ' +
          'and I would be happy to rewrite any part of it if it is not.',
        youAttach: [file('BRF_Toner_L4_scan.pdf', '688 KB')],
        reply: 'Approved. Handwriting acceptable.',
      },
    ],
  },
};
