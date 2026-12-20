import type { ItemId } from '../run';
import { file, type DeptThread } from './types';

/** Internal Audit: how it signs off, and its four exchanges for each item. */

export const SIGN_OFF = 'cheers\ndarren';

export const THREADS: Record<ItemId, DeptThread> = {
  ribbon: {
    steps: [
      {
        reply:
          'hey, sure. just need the usual documents before a pantry opens: food hygiene cert, fire safety cert, and the coffee machine\'s warranty. standard stuff',
      },
      {
        you:
          'Thank you so much for your quick reply! The food hygiene certificate and the fire safety certificate are attached. ' +
          'I am afraid I have not been able to find the coffee machine\'s warranty yet, but I am still looking.',
        youAttach: [file('Food_Hygiene_Cert_L3_Pantry.pdf', '310 KB'), file('Fire_Safety_Cert_L3_Pantry.pdf', '280 KB')],
        reply: 'no rush. it\'s probably still in the box. quick question, is it the one with the milk frother?',
      },
      {
        you:
          'You were right, the warranty was in the box. It is attached. I can also confirm that it is the one with the milk frother, ' +
          'and that it can make eleven kinds of coffee.',
        youAttach: [file('Coffee_Machine_Warranty.pdf', '1.4 MB')],
        reply:
          'eleven. ok. one finding though: there\'s no barista at the opening. eleven kinds of coffee and nobody trained to make them. that\'s a risk\n\n' +
          'my barista training cert is attached. no reason',
        replyAttach: [file('Barista_Fundamentals_Certificate_D_Lim.pdf', '330 KB')],
      },
      {
        you:
          'Thank you for pointing this out, and congratulations on your certification! I did not realise anyone in the company was a trained barista.\n\n' +
          'If you are free, would you be willing to be the barista at the opening? I have added you to the invitation list and the run-of-show, both attached. ' +
          'You would be on right after the ribbon-cutting.',
        youAttach: [file('Pantry_Opening_Invitation_List.xlsx', '18 KB'), file('Pantry_Opening_Run-of-Show.docx', '28 KB')],
        reply: 'approved. finding closed. i\'ll bring my own apron',
      },
    ],
  },
  stamp: {
    steps: [
      {
        reply:
          'all good from me. one thing though. the cat\'s promotion was never reversed, so as per the org chart it\'s still a Senior Manager. ' +
          'and it\'s in your approval chain. so it has to approve too',
      },
      {
        you:
          'Thank you for letting me know. I did not realise the cat was in my approval chain. ' +
          'May I ask where I might find it? It does not seem to have a desk.',
        reply: 'try the server room. it likes it warm in there',
      },
      {
        you:
          'Thank you! I found the cat in the server room, and showed it the form. It sat on the form for some time, and left a paw print in the approval box. ' +
          'A scan of the form is attached.',
        youAttach: [file('Approval_Form_Paw_Print.pdf', '880 KB')],
        reply: 'nice. small finding: the paw print isn\'t dated',
      },
      {
        you:
          'My apologies for missing that. I have dated the form, and signed it as a witness. The updated scan is attached. ' +
          'The cat did not object.',
        youAttach: [file('Approval_Form_Paw_Print_Dated.pdf', '890 KB')],
        reply: 'approved. tell it it\'s doing great',
      },
    ],
  },
  stickers: {
    steps: [
      {
        reply:
          'looks fine. just one small finding so i have something to write: Lack of Escalation Criteria. ' +
          'there\'s nothing in writing that says what objectively counts as urgent',
      },
      {
        you:
          'Thank you for the finding. I have drafted an Urgency Assessment Rubric (v1.0), and it is attached. ' +
          'It has five levels, from "Level 1: can wait until after lunch" to "Level 5: the building is on fire".',
        youAttach: [file('Urgency_Assessment_Rubric_v1.0.pdf', '76 KB')],
        reply: 'love it. level 3 says "needed by end of day" though. whose end of day? i leave at 5',
      },
      {
        you:
          'That is a very good point. I have updated the rubric to define end of day as 6 pm, and noted that it does not apply to anyone who has already left. ' +
          'Version 1.1 is attached.',
        youAttach: [file('Urgency_Assessment_Rubric_v1.1.pdf', '77 KB')],
        reply:
          'perfect. this should really be company-wide. i\'ll share it with the Urgency Rationalisation Framework team, they can own it. ' +
          'they only accept documents in their template though. attached',
        replyAttach: [file('URF_Document_Template_v3.docx', '84 KB')],
      },
      {
        you:
          'Thank you so much, I would be honoured. I have moved the rubric into the Urgency Rationalisation Framework template, and it is attached. ' +
          'The template asks for an urgency level for the document itself, so I have marked it "Level 1: can wait until after lunch".',
        youAttach: [file('URF_Urgency_Assessment_Rubric_v1.1.docx', '88 KB')],
        reply: 'approved. finding closed. URF team says thanks, they\'ve been meaning to define urgent since last FY',
      },
    ],
  },
  poster: {
    steps: [
      {
        reply:
          'looks good. one note though. the rowers are rowing in opposite directions. accurate, honestly',
      },
      {
        you:
          'Thank you for spotting that. The background image was AI-generated, and I am afraid every version I tried had the rowers going in different directions. ' +
          'I hope it is all right to leave them as they are.',
        reply: 'nah leave them. actually, can i see your prompts? might be able to help',
      },
      {
        you:
          'Thank you, that is very kind of you! My prompts are attached. The one I used in the end was ' +
          '"four people rowing a boat together at sunset, teamwork, inspiring, professional".',
        youAttach: [file('Background_Image_Prompts.txt', '2 KB')],
        reply:
          'thought so. try "all four rowers facing the same way, oars in sync, seen from the side". ' +
          'and add "deep orange sunset". trust me',
      },
      {
        you:
          'Thank you so much! I have generated the background again with your prompt, and the rowers are now all facing the same way. ' +
          'The sunset is a deep orange too. The vendor\'s updated mock-up is attached.',
        youAttach: [file('Poster_Mockup_Orange_Sunset.pdf', '2.2 MB')],
        reply: 'approved. nice. no idea why this was routed to me for approval btw',
      },
    ],
  },
  toner: {
    steps: [
      {
        reply:
          'Thank you for your email. I am currently on leave, with limited access to email. I will respond on my return.\n\nDarren Lim\nInternal Audit',
        bare: true,
      },
      {
        you:
          'I am so sorry to bother you while you are on leave. I just wanted to make sure this did not get lost in your inbox. ' +
          'There is no rush at all, and I would be grateful for your approval whenever you are back.',
        reply:
          'Thank you for your email. I am currently representing the company at HYROX. For urgent matters, please contact Internal Audit.\n\nDarren Lim\nInternal Audit',
        bare: true,
      },
      {
        you:
          'My apologies for writing again. I tried contacting Internal Audit, as your auto-reply suggests, and the email came back to you. ' +
          'Please do not feel any pressure. I only wanted to check whether there might be anyone else who could approve the request in the meantime.',
        reply:
          'Thank you for your email. I am currently away at a pickleball tournament, with very limited connectivity. I will respond between matches.\n\nDarren Lim\nInternal Audit',
        bare: true,
      },
      {
        you:
          'I hope the tournament is going well, and I am very sorry to write once more. Procurement\'s sign-off is only valid for 14 (fourteen) calendar days, ' +
          'so I thought I should try one last time. If you have any objections, I would be happy to address them.',
        reply: 'No objections.\n\nSent from my phone',
        bare: true,
      },
    ],
  },
};
