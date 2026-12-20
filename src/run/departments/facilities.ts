import type { ItemId } from '../run';
import { file, type DeptThread } from './types';

/** Facilities: how it signs off, and its four exchanges for each item. */

export const SIGN_OFF = 'Thanks,\nAisyah';

export const THREADS: Record<ItemId, DeptThread> = {
  // GUESS: the fire exit hook was not marked chosen.
  ribbon: {
    steps: [
      {
        reply:
          'The new pantry\'s doorway is part of a fire escape route. Nothing may be placed across a fire escape route, including ribbon. Sorry.',
      },
      {
        you:
          'Thank you for letting me know, and I am sorry I did not check. If I may, could the ribbon be cut straight away, ' +
          'so that the doorway is only blocked for a second or two?',
        reply: 'The fire code doesn\'t have a minimum time. A second is still an obstruction.',
      },
      {
        you:
          'Thank you for explaining. I have read the fire code, and as I understand it, a fire warden may approve a temporary obstruction during an event, ' +
          'as long as the warden is present throughout. Would that be an option?',
        reply:
          'It would. Unfortunately, the fire warden for Level 3 is Alvin. He hasn\'t attended a fire drill since 2019. ' +
          'Every drill since then, he has happened to be on leave or working from home.',
      },
      {
        you:
          'In that case, I would be happy to volunteer as Level 3\'s fire warden, if Facilities would have me. I completed the fire warden e-learning during my lunch break, ' +
          'and my certificate is attached. I will stand next to the ribbon throughout the ceremony.',
        youAttach: [file('Fire_Warden_eLearning_Certificate.pdf', '210 KB')],
        reply:
          'Approved. Welcome to the fire warden team. Your first task: please check all 14 fire extinguishers on Level 3. ' +
          'Nobody has since 2019. Checklist attached.',
        replyAttach: [file('Fire_Extinguisher_Monthly_Checklist_L3.pdf', '52 KB')],
      },
    ],
  },
  stamp: {
    steps: [
      {
        reply:
          'After noise complaints about month-end stamping in the open-plan office, stamping is now only allowed on an approved stamping mat. ' +
          'Can you confirm Operations has one?',
      },
      {
        you:
          'Thank you for letting me know. I am afraid Operations does not have a stamping mat, so I submitted a separate request for one this morning. ' +
          'Unfortunately, it was rejected by Finance. Of the 3 (three) quotations, the cheapest mat costs $38, and the stamp costs $4.20. ' +
          'As I understand it, an accessory cannot cost more than the asset it serves. Finance\'s reply ("Accessory exceeds value of asset. Rejected.") is attached.',
        youAttach: [file('RE_Request_for_Stamping_Mat_Finance.msg', '18 KB')],
        reply: 'Of course it was. Then I can\'t approve this yet, sorry. The mat spec is attached, in case you find something equivalent that we already own.',
        replyAttach: [file('Approved_Stamping_Mat_Spec.pdf', '140 KB')],
      },
      {
        you:
          'Thank you for the spec. I may have found an equivalent. The old pantry has a cork Employee of the Month board, which meets every requirement: ' +
          'it is cork, it is more than A4 in size, and it is at least 5 mm thick. It was last updated in March 2017.\n\n' +
          'Would it be acceptable to repurpose it as a stamping mat?',
        reply: 'The one with all the drawing-pin holes? Take it. Please do a noise test first and send me the reading.',
      },
      {
        you:
          'Thank you! I have done the noise test, and the reading is attached. Stamping on the board measured 38 dB, which I understand is quieter than the office air-conditioning. ' +
          'I have also taken down the 2017 Employee of the Month, and returned the photo to her desk.',
        youAttach: [file('Noise_Test_Reading.pdf', '55 KB')],
        reply: 'Approved. And thank you for taking the board.',
      },
    ],
  },
  stickers: {
    steps: [
      {
        reply:
          'Sure. But I noticed Alvin\'s email in the trail says "We\'re running out". ' +
          'Can I ask why Operations goes through so many URGENT stickers?',
      },
      {
        you:
          'Of course. As I understand it, Alvin uses them whenever something needs to be done quickly. ' +
          'He mentioned that Facilities handles anything marked URGENT on the same day, and that this has been "a game changer".',
        reply:
          'That explains it. His office aircon has been "urgently" adjusted 37 times this year. ' +
          'There was also an urgent new chair, and an urgent desk fridge.',
      },
      {
        you:
          'I am very sorry. I had no idea, and I hope I have not got anyone into trouble. Is there anything I can do to help?',
        reply:
          'It\'s not your fault. I have closed the loophole: from today, URGENT requests to Facilities need the Director\'s approval. ' +
          'Can you let Alvin know before I approve this?',
      },
      {
        you: 'I have let Alvin know, and he has replied "noted". His reply is attached.',
        youAttach: [file('RE_Facilities_URGENT_Requests_Alvin.msg', '19 KB')],
        reply: 'Approved. Please also let him know that his aircon is set to 24 degrees, and it is staying at 24 degrees.',
      },
    ],
  },
  // GUESS: the Blu-Tack permit hook was not marked chosen.
  poster: {
    steps: [
      {
        reply: 'No nails in the walls. Blu-Tack needs a Wall Adhesive Permit (WAP). Form attached.',
        replyAttach: [file('Wall_Adhesive_Permit_Form.pdf', '74 KB')],
      },
      {
        you:
          'Thank you for sending the form. I have completed the WAP application, and it is attached. ' +
          'Under "Adhesive", I have written "Blu-Tack (4 pieces, one per corner)".',
        youAttach: [file('WAP_Application_Pantry_Poster.pdf', '80 KB')],
        reply:
          'Section D is blank. Anything larger than A2 also needs a Wall Load Assessment, so the wall can take the weight. Template attached.',
        replyAttach: [file('Wall_Load_Assessment_Template.docx', '58 KB')],
      },
      {
        you:
          'My apologies for missing Section D. I have filled it in, and completed the Wall Load Assessment as well. Both are attached. ' +
          'According to the vendor\'s specifications, the poster will be A1, printed on 200 gsm paper, so it will weigh about 100 grams. ' +
          'I have rounded it up to 150 grams to include the Blu-Tack, just to be safe.',
        youAttach: [file('WAP_Application_Pantry_Poster_v2.pdf', '81 KB'), file('Wall_Load_Assessment_TEAMWORK_Poster.pdf', '64 KB')],
        reply:
          'The wall can take it. Last thing: whoever puts up Blu-Tack has to take it down without leaving a mark. ' +
          'Please sign the Adhesive Residue Undertaking. Attached. The pantry wall has stains from every poster since 2016, and nobody ever signed one.',
        replyAttach: [file('Adhesive_Residue_Undertaking.pdf', '41 KB')],
      },
      {
        you:
          'Of course. The signed undertaking is attached. I have also looked up how to remove old Blu-Tack stains, ' +
          'and I would be happy to clean the ones that are already there, so that the poster goes up on a clean wall.',
        youAttach: [file('Adhesive_Residue_Undertaking_SIGNED.pdf', '44 KB')],
        reply: 'Approved. If you can get those stains off, you can put up whatever you like.',
      },
    ],
  },
  toner: {
    steps: [
      {
        reply:
          'The Level 3 and Level 4 printers are a legacy model. Before any consumables are ordered for legacy equipment, ' +
          'I need a Legacy Equipment Risk Assessment (LERA). Template attached.',
        replyAttach: [file('LERA_Template_v2.docx', '66 KB')],
      },
      {
        you:
          'Thank you for the template. I have completed the LERA, and it is attached. Under "Risk", I have written "Printer may stop working". ' +
          'Under "Mitigation", I have written "Same model as the Level 3 printer, which is scheduled for replacement next FY".',
        youAttach: [file('LERA_Printer_L4.pdf', '92 KB')],
        reply:
          'Wait. If the Level 4 printer is the same model, it should have been flagged for replacement too. I have flagged it.',
      },
      {
        you:
          'I am so sorry, I did not mean to cause any trouble. May I ask whether this means the Level 4 printer can no longer get toner either?',
        reply: 'Correct. From today, no further toner will be purchased for it.',
      },
      {
        you:
          'Thank you for confirming. If I may, my request was signed off by Procurement before the Level 4 printer was flagged (see the reference in the trail below). ' +
          'Would it be possible for it to be considered under the rules at the time it was submitted?',
        reply: 'Fair. Approved. But this is the last one. Future toner requests for Level 4 won\'t go through.',
      },
    ],
  },
};
