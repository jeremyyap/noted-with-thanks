import type { ItemId } from '../run';
import { file, type DeptThread } from './types';

/** Sustainability: how it signs off, and its four exchanges for each item. */

export const SIGN_OFF = 'Have a green day!\nSunny';

export const THREADS: Record<ItemId, DeptThread> = {
  ribbon: {
    steps: [
      {
        reply:
          'Love this!! A new pantry is a wonderful chance to build greener habits together.\n\n' +
          'Sustainability is happy to approve, as long as the ribbon is reused at the next opening. Single-use ribbon is something we are really trying to move away from!',
      },
      {
        you:
          'Thank you so much for your support, and for the work Sustainability does. I completely agree that we should avoid single-use items wherever possible.\n\n' +
          'I did want to flag one small issue, though. Once the ribbon has been cut, it will be in two pieces, and I am not sure it could be used for another ribbon-cutting. ' +
          'However, I would be very happy to promise that both pieces will be repurposed for other uses.',
        reply: 'Two pieces means TWO second lives! What other uses did you have in mind? It would be great to list them in a Circularity Declaration (template attached).',
        replyAttach: [file('Circularity_Declaration_Template.docx', '52 KB')],
      },
      {
        you:
          'Thank you for the template! Please find attached the completed Circularity Declaration. In summary, the two pieces will be repurposed as follows:\n\n' +
          '1. Tying bundles of files for archiving.\n' +
          '2. A lanyard for the new pantry\'s spare key.\n\n' +
          'Any offcuts will be kept in the stationery cupboard for gift-wrapping at farewells.',
        youAttach: [file('Circularity_Declaration_Red_Ribbon.pdf', '91 KB')],
        reply: 'This is SO thoughtful. One last question: what is the ribbon made of?',
      },
      {
        you:
          'According to Vendor B\'s quotation (see trail below), the ribbon is 100% polyester. I understand this is not ideal, and I am sorry I did not check earlier. ' +
          'On the bright side, polyester is very durable, so both pieces should stay in service for many years, ' +
          'and I will make sure neither of them ends up in the bin.',
        reply: 'Approved! Thank you for taking a stand on single-use ribbon. You could say we\'re all tied up in this together.',
      },
    ],
  },
  stamp: {
    steps: [
      {
        reply:
          'Yes!! Sustainability is happy to approve, as long as the new stamp uses green ink. ' +
          'Every approval could be a little reminder that we are going green!',
      },
      {
        you:
          'Thank you so much for your support. I have checked with the vendors, and none of the three on the approved list stock a stamp in green ink. ' +
          'The only one I could find is from a supplier overseas, and it would need to be air-freighted to us. The quotation is attached.\n\n' +
          'I wanted to flag this in case air freight is a concern for Sustainability.',
        youAttach: [file('Quotation_Overseas_Green_Ink.pdf', '66 KB')],
        reply: 'Air freight is totally fine, as long as the ink is green! Is the ink plant-based? Some green inks are only green on the outside.',
      },
      {
        you:
          'I am glad to report that the ink is soy-based, and the vendor\'s product sheet is attached. ' +
          'I have also asked whether refills are available, so that the ink pad can be topped up rather than replaced.',
        youAttach: [file('Ink_Product_Sheet_Soy_Green.pdf', '120 KB')],
        reply: 'Refills are perfect. Could the stamp also say "APPROVED" with a little leaf next to it? 🌱',
      },
      {
        you:
          'I love the idea! Unfortunately, a custom design would need 3 (three) new quotations, and the vendors estimate 4 to 6 weeks. ' +
          'Finance has also been making do without a working stamp for some time.\n\n' +
          'As a compromise, would a green handle be acceptable? The overseas supplier has one in stock, at no extra cost, and it can come on the same flight.',
        reply: 'A green handle is perfect. Approved! You have really stamped your mark on our green journey.',
      },
    ],
  },
  stickers: {
    steps: [
      {
        reply:
          'What a great opportunity! Stickers that everyone already looks at are the perfect platform to highlight environmental issues.\n\n' +
          'Sustainability is happy to approve, as long as images of endangered animal species are printed on them. After all, what could be more URGENT?',
      },
      {
        you:
          'Thank you for your support, and what a lovely idea. I have checked with the vendors, and Vendor B can print a custom image on each sticker for the same price.\n\n' +
          'Could you advise which species you would like? I did not want to choose one myself and leave any of them out.',
        reply: 'Sunda pangolin, Malayan tiger, straw-headed bulbul and the hawksbill turtle, one per sticker! Could each one also show how many are left in the wild?',
      },
      {
        you:
          'Thank you! Please find attached a mock-up from Vendor B, with all four species and their numbers. ' +
          'Each sticker shows the animal, the number left in the wild, and "URGENT" underneath. ' +
          'I hope that is acceptable, but I am happy to ask for another version.',
        youAttach: [file('Sticker_Mockup_Endangered_v1.pdf', '1.1 MB')],
        reply: 'They are beautiful, and they really do look URGENT now. Are the stickers recyclable?',
      },
      {
        you:
          'The stickers are paper-based, and the vendor has confirmed that the backing sheets can go in the paper recycling bin. ' +
          'I have also asked for the stickers to be delivered without plastic wrapping.',
        reply: 'Approved! Let\'s make sustainability URGENT. 🐢',
      },
    ],
  },
  poster: {
    steps: [
      {
        reply:
          'TEAMWORK is so important, especially for the planet! Sustainability is happy to approve, ' +
          'as long as the poster is printed on recycled paper, and carries a "Printed on 100% recycled paper" badge.',
      },
      {
        you:
          'Thank you so much for your support. Vendor B offers the poster on 100% recycled paper at no extra cost, and I have added the badge to the bottom corner. ' +
          'A mock-up is attached.',
        youAttach: [file('Poster_Mockup_Recycled_v1.pdf', '2.2 MB')],
        reply: 'Love it! Could the badge be a bit bigger, so people can actually see it? It\'s the most important part!',
      },
      {
        you:
          'Of course. I have made the badge larger, and the updated mock-up is attached. ' +
          'I should mention that the badge is now slightly larger than the word "TEAMWORK", but I hope that is in keeping with your priorities.',
        youAttach: [file('Poster_Mockup_Recycled_v2.pdf', '2.3 MB')],
        reply: 'Perfect!! One more thing: the poster won\'t be laminated, will it? Lamination makes paper unrecyclable!',
      },
      {
        you:
          'I can confirm that the poster will not be laminated. I have let the vendor know, and asked for the order to be updated. ' +
          'To protect it from splashes in the pantry, I will put it up away from the sink.',
        reply: 'Approved! TEAMWORK makes the green dream work!',
      },
    ],
  },
  toner: {
    steps: [
      {
        reply:
          'Sustainability is happy to approve, as long as Operations commits to printing double-sided, ' +
          'and in an eco font. The eco font has tiny holes in every letter, and saves up to 20% of toner!',
      },
      {
        you:
          'Thank you so much for your support. I have set every computer in Operations to print double-sided by default.\n\n' +
          'I have also installed the eco font, and a sample printout is attached. ' +
          'The holes are quite noticeable on the forms, but I can confirm that every word is still readable.',
        youAttach: [file('Eco_Font_Sample.pdf', '74 KB')],
        reply: 'This is wonderful! Could Operations also print in a smaller font size? Every point saves toner!',
      },
      {
        you:
          'Thank you for the suggestion. I have tried 8 point, but at that size the holes take up most of each letter, and I am afraid the forms are hard to read. ' +
          'I have attached a sample, and suggest 10 point as a compromise.\n\n' +
          'If I may also suggest something: the Level 4 printer prints a banner page with the user\'s name before every job, and they all go straight into the bin. ' +
          'Would Sustainability support switching the banner pages off? I estimate it would save about a third of the paper and toner Operations uses.',
        youAttach: [file('Eco_Font_Sample_8pt.pdf', '71 KB')],
        reply:
          '10 point it is! Switching off the banner pages is a lovely idea, but I\'m afraid that\'s outside my remit. 😊\n\n' +
          'Last thing: could the old toner cartridge go back to the manufacturer\'s recycling programme?',
      },
      {
        you:
          'Of course. I have registered for the manufacturer\'s cartridge return programme, and the empty cartridge from the Level 4 printer will go back in the box the new one comes in.',
        reply: 'Approved! Thank you for helping us toner down our footprint.',
      },
    ],
  },
};
