import type { ItemId } from '../run';
import { file, type DeptThread } from './types';

/** Legal: how it signs off, and its four exchanges for each item. */

export const SIGN_OFF =
  'Kind regards,\nGrace\n\n' +
  'This email is confidential and may be legally privileged. It does not constitute legal advice. ' +
  'If you are not the intended recipient, you are not permitted to find it helpful.';

export const THREADS: Record<ItemId, DeptThread> = {
  ribbon: {
    steps: [
      {
        reply:
          'Thank you for the request. Before we come to the ribbon, I note that the new pantry is to be called "The Kopi Bean". ' +
          '"The Kopi Bean" is a registered trademark of a café chain, and using it on our premises exposes the company to a claim of infringement.\n\n' +
          'Legal therefore cannot approve the cutting of any ribbon until the pantry has been renamed.',
      },
      {
        you:
          'Thank you for catching this, and I am very sorry for the trouble. I had no idea the name was taken.\n\n' +
          'I ran a quick staff vote this morning, and the top three names were "Kopi Corner", "The Daily Grind" and "Bean There". The results are attached. ' +
          'Could you let me know whether any of these would be acceptable?',
        youAttach: [file('Pantry_Name_Vote_Results.xlsx', '19 KB')],
        reply:
          'Thank you for moving so quickly. Unfortunately, all three are registered: "Kopi Corner" by a coffee shop chain, "The Daily Grind" 14 times, and "Bean There" by a travel agency.\n\n' +
          'I would suggest a name that is less distinctive.',
      },
      {
        you:
          'Thank you for checking. I have run a second vote, asking for names that are less distinctive. The results are attached. ' +
          'The top three were "Brew Haven", "Central Perk" and "Sip Happens".',
        youAttach: [file('Pantry_Name_Vote_Results_Round_2.xlsx', '21 KB')],
        reply:
          '"Brew Haven" and "Sip Happens" are both registered. "Central Perk" belongs to a television studio.\n\n' +
          'In my experience, the more creative the name, the more likely it is that someone owns it.',
      },
      {
        you:
          'Thank you, that is very helpful. In that case, may I propose a name that is not creative at all: "Level 3 Pantry"? ' +
          'As I understand it, a name that only describes what something is cannot usually be registered as a trademark. ' +
          'I have checked the register, and it is not taken.',
        reply:
          'That is correct, and "Level 3 Pantry" is acceptable. Approved, on the condition that the sign also reads "Not affiliated with any café", for the avoidance of doubt.',
      },
    ],
  },
  stamp: {
    steps: [
      {
        reply:
          'Thank you for the request. Legal has no objection to a new stamp. However, the old stamp raises a question. ' +
          'Every form stamped "APPRO ED" since the V wore off is ambiguous: "APPRO ED" could be read as something other than "APPROVED".\n\n' +
          'Could you send me a list of the forms affected?',
      },
      {
        you:
          'Thank you for raising this. I would not have thought of it. I have gone through the filing room, and found 312 (three hundred and twelve) forms stamped "APPRO ED". ' +
          'The list is attached, with each form\'s number and date.',
        youAttach: [file('APPRO_ED_Forms_List.xlsx', '64 KB')],
        reply:
          'Thank you, this is very thorough. I am drafting a clause to ratify those approvals. For the clause, I need the date on which the V wore off.',
      },
      {
        you:
          'From the forms, the last clear "APPROVED" was on 3 March, and the first "APPRO ED" was on 4 March. ' +
          'I should mention that the V had been fading for about a week before that, so some forms show only part of a V. ' +
          'I have marked those in yellow on the attached list.',
        youAttach: [file('APPRO_ED_Forms_List_v2.xlsx', '66 KB')],
        reply:
          'Noted. I have drafted the clause: every "APPRO ED" approval shall be read as if it had the V, and a partial V shall be read as a V.\n\n' +
          'For Legal to ratify them, the department that holds the forms must submit a Request for Ratification (RFR-1). Form attached.',
        replyAttach: [file('RFR-1_Request_for_Ratification.docx', '58 KB')],
      },
      {
        you:
          'Thank you for drafting the clause, and for sending the form. The completed RFR-1 is attached. ' +
          'Under "Reason for ratification", I have written "The V wore off". I have also attached my list of the 312 (three hundred and twelve) forms, ' +
          'in case it is useful as a schedule.',
        youAttach: [file('RFR-1_APPRO_ED_Approvals.pdf', '84 KB'), file('APPRO_ED_Forms_List_v2.xlsx', '66 KB')],
        reply:
          'Thank you, this is exactly what was needed. The ratification, with your list as its schedule, is attached.\n\n' +
          'Approved, with one further clause: the V of the new stamp shall be inspected once a year, so that this does not happen again.',
        replyAttach: [file('Ratification_of_APPRO_ED_Approvals.pdf', '310 KB')],
      },
    ],
  },
  // GUESS: the disclaimer hook was not marked chosen.
  stickers: {
    steps: [
      {
        reply:
          'Thank you for the request. Marking a document URGENT may be taken to create an obligation to respond within a reasonable time. ' +
          'Legal can approve, as long as every sticker carries the following wording: "Urgency is indicative only and creates no obligation.',
      },
      {
        you:
          'Thank you for the wording. I have asked Vendor B to add it to the stickers, and their proof is attached. ' +
          'To fit the disclaimer under "URGENT", they have made each sticker a little larger, about the size of a business card.',
        youAttach: [file('Sticker_Proof_Disclaimer_v1.pdf', '230 KB')],
        reply:
          'Thank you. As the disclaimer will appear on company-issued material, please submit a Disclaimer Approval Form (DAF). Form attached.',
        replyAttach: [file('DAF_Disclaimer_Approval_Form_v2.docx', '70 KB')],
      },
      {
        you:
          'Thank you for sending the form. The completed DAF is attached, together with the proof. ' +
          'Under "Where the disclaimer will appear", I have written "On every URGENT sticker, under the word URGENT".',
        youAttach: [file('DAF_URGENT_Stickers.pdf', '82 KB')],
        reply:
          'Thank you. Section 4, "Who may rely on this disclaimer", cannot be left blank. ' +
          'Section 4 must also be printed on the sticker, as part of the disclaimer.',
      },
      {
        you:
          'My apologies for missing Section 4. I have filled it in as "Anyone who receives a document marked URGENT", and the updated DAF is attached.\n\n' +
          'I have also asked the vendor to add it to the sticker. To fit it, the sticker is now about the size of a postcard. The updated proof is attached.',
        youAttach: [file('DAF_URGENT_Stickers_v2.pdf', '83 KB'), file('Sticker_Proof_Disclaimer_v2.pdf', '236 KB')],
        reply:
          'That is compliant. Approved.\n\nFor the avoidance of doubt, the sticker may be larger than the document it is stuck to.\n\n' +
          'DISCLAIMER: This approval is given without prejudice, is indicative only, and shall not be construed as creating any obligation, express or implied, ' +
          'on the part of Legal or any of its officers, notwithstanding anything to the contrary herein, save as otherwise agreed in writing, which it is not.',
      },
    ],
  },
  poster: {
    steps: [
      {
        reply: 'Thank you for the request. Before Legal can approve, could you confirm that the poster\'s image is licensed?',
      },
      {
        you:
          'Thank you for checking. The background image (four rowers at sunset) is one I generated with AI and gave to the vendor, ' +
          'so I believe no licence is needed. The prompt I used is attached, for your reference.',
        youAttach: [file('Background_Image_Prompt.txt', '1 KB')],
        reply:
          'Thank you. Under the company\'s AI policy, any content made by AI must carry a disclosure. ' +
          'The poster must therefore read "TEAMWORK", with "(AI-generated)" underneath.',
      },
      {
        you:
          'Thank you for explaining. I have asked the vendor to add the disclosure, and the proof is attached. ' +
          'The poster now reads "TEAMWORK (AI-generated)". I hope this is what you had in mind.',
        youAttach: [file('Poster_Proof_Disclosure_v1.pdf', '2.1 MB')],
        reply:
          'Thank you. Under the AI policy, AI-generated content displayed in a common area must also be registered with an AI Content Declaration Form. Form attached.',
        replyAttach: [file('AI_Content_Declaration_Form_v1.docx', '62 KB')],
      },
      {
        you:
          'Thank you for sending the form. The completed AI Content Declaration Form is attached. ' +
          'Under "Extent of human involvement", I have written "None, as disclosed on the poster". ' +
          'Under "Location", I have written "Pantry".',
        youAttach: [file('AI_Content_Declaration_TEAMWORK_Poster.pdf', '71 KB')],
        reply: 'That is compliant. Approved.',
      },
    ],
  },
  toner: {
    steps: [
      {
        reply:
          'Thank you for the request. As Legal is on Level 4, the Level 4 printer is Legal\'s. ' +
          'Before Operations uses it, I will need a Printer Terms of Use Agreement to be signed. A draft is attached.',
        replyAttach: [file('Printer_Terms_of_Use_L4_DRAFT.docx', '140 KB')],
      },
      {
        you:
          'Thank you for sending the agreement, and I am sorry for not realising the printer was Legal\'s. I have read all 14 pages, ' +
          'and I just have one question. Clause 4.2 says that Operations shall bring its own toner. I believe that is what this request is, but I wanted to confirm.',
        reply:
          'That is correct. Please also note clause 7: Operations must not look at anything in the tray, as Legal\'s confidential documents may be left there.',
      },
      {
        you:
          'Thank you for pointing this out. May I ask how Operations should collect its printouts without looking at the tray? ' +
          'I would like to make sure we comply.\n\n' +
          'One idea: Operations could print a cover sheet that says "OPERATIONS" before every print job, and only take the pages under it, without looking at anything else.',
        reply: 'A cover sheet is acceptable. I have added it as clause 7.3. Please initial every page and sign the last.',
      },
      {
        you:
          'Thank you very much. The signed agreement is attached, with every page initialled. ' +
          'As the Level 3 printer is out of toner, I printed it on the Level 4 printer, with a cover sheet. I did not look at anything in the tray.',
        youAttach: [file('Printer_Terms_of_Use_L4_SIGNED.pdf', '1.6 MB')],
        reply:
          'Received. Approved.\n\n' +
          'Please note that a breach of any clause, including clause 7, entitles Legal to terminate Operations\' access to the Level 4 printer with immediate effect, ' +
          'and to recover any toner used in breach.',
      },
    ],
  },
};
