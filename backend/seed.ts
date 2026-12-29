// Starter catalogue for EdeafyX Academy and demo interpreter listings.
// Loaded once into an empty database so a new install has real content to explore.

export interface SeedQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export interface SeedLesson {
  id: string;
  title: string;
  durationMin: number;
  videoUrl: string;
  videoPath: string;
  transcript: string;
  keySigns: string[];
}

export interface SeedModule {
  id: string;
  title: string;
  lessons: SeedLesson[];
  mcqs: SeedQuestion[];
}

export interface SeedCourse {
  title: string;
  shortDesc: string;
  detailedDesc: string;
  category: string;
  level: string;
  signLanguage: string;
  isCohort: boolean;
  maxCohortSize: number;
  waitlistTrigger: number;
  cohortStart: string;
  preEval: SeedQuestion[];
  midEval: SeedQuestion[];
  finalEval: SeedQuestion[];
  modules: SeedModule[];
}

let counter = 0;
function q(question: string, options: string[], correctIndex: number): SeedQuestion {
  counter += 1;
  // Rotate options so the right answer does not always sit in the same place.
  const shift = (counter * 7) % options.length;
  const rotated = options.map((_, i) => options[(i + shift) % options.length]);
  const newIndex = (correctIndex - shift + options.length) % options.length;
  return { id: 'sq' + counter, question, options: rotated, correctIndex: newIndex };
}
function l(title: string, durationMin: number, transcript: string, keySigns: string[]): SeedLesson {
  counter += 1;
  return { id: 'sl' + counter, title, durationMin, videoUrl: '', videoPath: '', transcript, keySigns };
}
function m(title: string, lessons: SeedLesson[], mcqs: SeedQuestion[]): SeedModule {
  counter += 1;
  return { id: 'sm' + counter, title, lessons, mcqs };
}

export const seedCourses: SeedCourse[] = [
  {
    title: 'Digital Skills for Work',
    shortDesc: 'Use your phone, email and chat apps with confidence at work, and stay safe online.',
    detailedDesc:
      'You will set up your phone as a work tool, write clear work messages, join video calls with captions and protect your accounts from scams. Every lesson comes in sign with a full text transcript. Short checks after each module show you the right answer when you miss one, so you learn as you go.',
    category: 'Digital skills',
    level: 'Beginner',
    signLanguage: 'Nigerian Sign Language',
    isCohort: false,
    maxCohortSize: 0,
    waitlistTrigger: 0,
    cohortStart: '',
    preEval: [
      q('Which of these is a strong password?', ['123456', 'password', 'Blue7!Mango#Lagos', 'your date of birth'], 2),
      q('What does a video call caption show you?', ['The speaker in sign', 'Spoken words as text', 'The meeting length', 'Your battery level'], 1),
      q('A message says you won money and asks for your bank PIN. What is it most likely?', ['A real prize', 'A scam', 'A bank update', 'A work task'], 1),
      q('Where should you write the reason for an email?', ['In the subject line', 'Nowhere', 'Only in the signature', 'In the attachment name only'], 0)
    ],
    midEval: [
      q('Which setting helps you notice calls without sound?', ['Flash alerts or vibration', 'Ringtone volume', 'Dark mode', 'Airplane mode'], 0),
      q('A good work email subject is:', ['Hi', 'Urgent!!!', 'Leave request for 12 to 14 March', 'No subject'], 2),
      q('Before you send a message to your manager you should:', ['Read it once more', 'Add many emojis', 'Send it to everyone', 'Remove the greeting'], 0),
      q('Which app feature lets a hearing colleague read what you type in real time?', ['Chat', 'Camera filter', 'Wallpaper', 'Alarm'], 0)
    ],
    finalEval: [
      q('Two step verification means:', ['You need a password and a second code to log in', 'You log in twice a day', 'Two people share one account', 'You change your password twice'], 0),
      q('You get a link from an unknown number asking you to log in to your bank. You should:', ['Click it quickly', 'Forward it to friends', 'Delete it and contact the bank through its official app', 'Reply with your PIN'], 2),
      q('To turn on live captions in most video call apps you look in:', ['More options or settings', 'The phone contacts', 'The camera roll', 'The calculator'], 0),
      q('A clear work message:', ['States what you need and by when', 'Uses only capital letters', 'Has no greeting or name', 'Is sent at midnight'], 0),
      q('What should you do before you share your screen in a meeting?', ['Close private tabs and messages', 'Turn off captions', 'Leave the meeting', 'Change your name'], 0),
      q('Which file type is best for sending a finished CV?', ['PDF', 'MP3', 'ZIP of photos', 'Screenshot of a screenshot'], 0),
      q('Flash alerts help Deaf users because they:', ['Show calls and messages with light', 'Make calls louder', 'Save data', 'Block adverts'], 0),
      q('If you think your account was hacked, the first step is:', ['Change your password and log out other devices', 'Buy a new phone', 'Wait a month', 'Post your password online'], 0)
    ],
    modules: [
      m('Your phone as a work tool', [
        l('Set up flash alerts and vibration', 9, 'Open your phone settings and find Accessibility. Turn on flash alerts so the camera light blinks for calls and messages. Set a strong vibration pattern for your work apps so you can tell them apart from personal chats.', ['PHONE', 'SETTINGS', 'LIGHT', 'VIBRATE']),
        l('Install and organise work apps', 12, 'Put the apps you use for work on one home screen. Turn off notifications you do not need during work hours. Keep your phone updated because updates fix security problems.', ['APP', 'WORK', 'UPDATE'])
      ], [
        q('Where do you usually find flash alerts?', ['Accessibility settings', 'Gallery', 'Calculator', 'Music player'], 0),
        q('Why should you keep your phone updated?', ['Updates fix security problems', 'Updates delete contacts', 'Updates stop calls', 'Updates hide apps'], 0),
        q('A different vibration pattern for work apps helps you:', ['Tell work alerts apart from personal ones', 'Charge faster', 'Save photos', 'Make calls cheaper'], 0)
      ]),
      m('Email and messaging at work', [
        l('Write a clear email', 11, 'Start with a greeting and the person name. Say what you need in the first line. Give dates and numbers. End with your name and phone number. Use the subject line to say the reason for the email.', ['EMAIL', 'SUBJECT', 'DATE', 'SEND']),
        l('Chat apps and video calls with captions', 13, 'Many teams use chat apps for quick questions. In video calls, turn on live captions from the settings or more options menu. Ask the host to add an interpreter or to share the agenda before the call.', ['CHAT', 'VIDEO CALL', 'CAPTION', 'INTERPRETER'])
      ], [
        q('What goes in the first line of a work email?', ['What you need', 'A joke', 'Your full life story', 'Nothing'], 0),
        q('Before a video call you can ask the host to:', ['Share the agenda and add an interpreter', 'Turn off all cameras', 'Mute captions', 'Cancel the call'], 0),
        q('Where do you set live captions in most call apps?', ['Settings or more options', 'Contacts', 'Camera', 'Wallpaper'], 0)
      ]),
      m('Staying safe online', [
        l('Spot scams and fake links', 10, 'Scam messages rush you, promise prizes or ask for your PIN. Banks never ask for your PIN by message. Check the sender and do not click links from unknown numbers. When in doubt, contact the company through its official app.', ['SCAM', 'LINK', 'BANK', 'PIN']),
        l('Protect your accounts', 12, 'Use long passwords that mix words, numbers and symbols. Turn on two step verification for email, banking and social media. If you think someone entered your account, change the password and log out of other devices.', ['PASSWORD', 'PROTECT', 'CODE'])
      ], [
        q('Banks ask for your PIN by message:', ['Never', 'Every week', 'On your birthday', 'When you travel'], 0),
        q('Two step verification adds:', ['A second code when you log in', 'A second phone number to call', 'A second email address', 'A second screen'], 0),
        q('A scam message often:', ['Rushes you or promises a prize', 'Comes from your manager in person', 'Has no link', 'Is written in sign'], 0)
      ])
    ]
  },
  {
    title: 'Start and Run a Small Business',
    shortDesc: 'Turn a skill into income. Find an idea, price it right and keep simple records.',
    detailedDesc:
      'This cohort course runs with a group of Deaf entrepreneurs who learn together and share progress in the course chat. You will test a business idea, work out your costs and profit, and set up a record book you can keep on paper or on your phone. Seats are limited so each cohort gets close support. When a cohort is full, you join the waitlist and move into the next cohort.',
    category: 'Entrepreneurship',
    level: 'Beginner',
    signLanguage: 'Nigerian Sign Language',
    isCohort: true,
    maxCohortSize: 25,
    waitlistTrigger: 10,
    cohortStart: '2026-10-19',
    preEval: [
      q('Profit is:', ['Money you receive minus your costs', 'All the money you receive', 'Money you borrow', 'Your bank balance'], 0),
      q('A customer is:', ['Someone who pays for your product or service', 'Your supplier', 'Your competitor', 'Your landlord'], 0),
      q('Why keep records?', ['To know if you make money', 'To please the neighbours', 'Records are not useful', 'To spend more'], 0),
      q('A fixed cost is:', ['A cost you pay even when you sell nothing, like rent', 'The cost of each item you sell', 'A discount', 'A tax refund'], 0)
    ],
    midEval: [
      q('If one bag costs you 2,000 naira to make and you sell it for 3,500 naira, your profit per bag is:', ['1,500 naira', '5,500 naira', '2,000 naira', '3,500 naira'], 0),
      q('Talking to possible customers before you start helps you:', ['Test if people want your product', 'Avoid all costs', 'Skip pricing', 'Get a loan instantly'], 0),
      q('Which cost changes with how many items you make?', ['Materials', 'Shop rent', 'Yearly licence', 'Signboard'], 0),
      q('A price that is too low can:', ['Make you lose money on each sale', 'Always bring profit', 'Remove your costs', 'Stop customers from buying'], 0)
    ],
    finalEval: [
      q('Revenue of 100,000 naira and costs of 70,000 naira give a profit of:', ['30,000 naira', '170,000 naira', '70,000 naira', '100,000 naira'], 0),
      q('The best first step to test a business idea is to:', ['Ask real people if they would pay for it', 'Buy a large shop', 'Print 1,000 flyers', 'Borrow money'], 0),
      q('Which is a variable cost for a tailor?', ['Fabric and thread', 'Shop rent', 'Sewing machine bought last year', 'Business name registration'], 0),
      q('A simple record book should show:', ['Date, what was sold or bought, and the amount', 'Only your customers names', 'Only your phone number', 'Only good days'], 0),
      q('To set a price you should cover your costs and:', ['Add your profit', 'Remove all profit', 'Copy any price you see', 'Guess'], 0),
      q('Separating business money from personal money helps you:', ['See the real performance of the business', 'Spend more at home', 'Avoid customers', 'Pay no costs'], 0),
      q('Your product sells well but you have no money at month end. You should first:', ['Check your records for where money goes', 'Close the business', 'Double the price at once', 'Stop keeping records'], 0),
      q('A good way for Deaf entrepreneurs to reach customers is:', ['Clear visual posts, photos and written price lists', 'Only radio adverts', 'Phone calls only', 'Hiding prices'], 0)
    ],
    modules: [
      m('Find and test a business idea', [
        l('Start from your skills', 10, 'List what you do well, such as sewing, hair, baking, repairs or design. Next to each skill write who needs it. The best ideas meet a need that people already pay for.', ['SKILL', 'IDEA', 'NEED']),
        l('Test with real customers', 12, 'Show your product to ten people. Ask what they would pay and what they would change. Write down every answer. If most people would not pay, change the idea before you spend money.', ['CUSTOMER', 'TEST', 'PAY'])
      ], [
        q('A strong business idea meets:', ['A need people already pay for', 'Only your wishes', 'No real need', 'A need nobody has'], 0),
        q('How many people does the lesson suggest you ask first?', ['Ten', 'One', 'None', 'One thousand'], 0),
        q('If most people would not pay, you should:', ['Change the idea before spending money', 'Spend more money', 'Ignore them', 'Stop talking to customers'], 0)
      ]),
      m('Price, cost and profit', [
        l('Fixed and variable costs', 11, 'Fixed costs stay the same each month, such as rent. Variable costs grow with each item you make, such as fabric. Add both to know the full cost of your business.', ['COST', 'RENT', 'MATERIAL']),
        l('Set a price that pays you', 13, 'Find the cost of one item. Add the profit you need. Check what similar products sell for. A price that is too low makes you lose money even when you are busy.', ['PRICE', 'PROFIT', 'MONEY'])
      ], [
        q('Rent is a:', ['Fixed cost', 'Variable cost', 'Profit', 'Discount'], 0),
        q('Price should cover the cost of one item plus:', ['Your profit', 'Nothing else', 'Your rent for a year', 'A random number'], 0),
        q('Fabric for a tailor is a:', ['Variable cost', 'Fixed cost', 'Tax', 'Profit'], 0)
      ]),
      m('Keep simple records', [
        l('Your daily record book', 9, 'Every day write the date, what you sold, what you bought and the amount. Keep receipts in one envelope or take photos of them on your phone.', ['RECORD', 'BOOK', 'RECEIPT']),
        l('Separate business and personal money', 10, 'Use a different wallet, account or envelope for the business. Pay yourself a fixed amount. This way you can see if the business really makes money.', ['SEPARATE', 'ACCOUNT', 'SALARY'])
      ], [
        q('Each record line should include:', ['Date, item and amount', 'Only the item', 'Only the date', 'Only the customer'], 0),
        q('Why pay yourself a fixed amount?', ['To see the real business performance', 'To spend all profit', 'To avoid records', 'To confuse the numbers'], 0),
        q('You can keep receipts by:', ['Taking photos of them on your phone', 'Throwing them away', 'Giving them to customers', 'Burning them'], 0)
      ])
    ]
  },
  {
    title: 'Know Your Rights at Work',
    shortDesc: 'Understand Nigeria\'s disability rights law and how to ask for support at work.',
    detailedDesc:
      'You will learn the main points of the Discrimination Against Persons with Disabilities (Prohibition) Act 2018, what reasonable support at work looks like for Deaf employees, and how to raise a concern in writing. This course gives general information to help you speak up. It is not legal advice.',
    category: 'Rights and advocacy',
    level: 'All levels',
    signLanguage: 'Nigerian Sign Language',
    isCohort: false,
    maxCohortSize: 0,
    waitlistTrigger: 0,
    cohortStart: '',
    preEval: [
      q('Nigeria has a national law against disability discrimination.', ['True', 'False'], 0),
      q('Asking your employer for an interpreter for a training day is:', ['A request for support', 'Illegal', 'Rude', 'Not allowed'], 0),
      q('Writing down a concern helps because:', ['You keep a record of what happened', 'It makes the problem bigger', 'Nobody reads it', 'It is not allowed'], 0)
    ],
    midEval: [
      q('The Nigerian disability rights law was signed in:', ['2019', '1960', '2005', '2024'], 0),
      q('Which body did the law set up?', ['The National Commission for Persons with Disabilities', 'The Central Bank', 'The Police Service Commission', 'The National Assembly'], 0),
      q('A reasonable support for a Deaf worker could be:', ['Written meeting notes or an interpreter', 'Removing all meetings', 'Lower pay', 'No training'], 0)
    ],
    finalEval: [
      q('The full name of the law is the Discrimination Against Persons with Disabilities (Prohibition) Act of:', ['2018', '1999', '2010', '2022'], 0),
      q('Under the law, public organisations should reserve at least what share of jobs for persons with disabilities?', ['5 percent', '50 percent', '1 percent', 'No share'], 0),
      q('Which is an example of reasonable support for a Deaf employee?', ['A sign language interpreter for key meetings', 'Being left out of meetings', 'Only verbal instructions', 'Removing email access'], 0),
      q('When you raise a concern at work, a good first step is to:', ['Write it down with dates and facts and send it to HR or your manager', 'Say nothing', 'Post it on social media first', 'Quit at once'], 0),
      q('The law created a commission to:', ['Promote and protect the rights of persons with disabilities', 'Collect taxes', 'Run schools only', 'Issue passports'], 0),
      q('This course gives:', ['General information, not legal advice', 'Legal advice for your case', 'A court order', 'A job offer'], 0),
      q('Keeping copies of emails and letters about your request helps you:', ['Show what you asked for and when', 'Lose track', 'Break the law', 'Nothing'], 0),
      q('An employer who refuses every support request without reason may be:', ['Discriminating against you', 'Following best practice', 'Helping you', 'Giving advice'], 0)
    ],
    modules: [
      m('The 2018 disability rights law', [
        l('What the law says', 12, 'In January 2019 Nigeria signed the Discrimination Against Persons with Disabilities (Prohibition) Act 2018 into law. It bans discrimination on the basis of disability and set up the National Commission for Persons with Disabilities.', ['LAW', 'RIGHTS', 'DISCRIMINATION']),
        l('Work and public life', 11, 'The law asks public organisations to reserve at least 5 percent of jobs for persons with disabilities. It also gave a transition period for public buildings and transport to become accessible.', ['WORK', 'JOB', 'ACCESS'])
      ], [
        q('The law bans discrimination on the basis of:', ['Disability', 'Height', 'Favourite food', 'Phone brand'], 0),
        q('Public organisations should reserve at least:', ['5 percent of jobs', '90 percent of jobs', 'No jobs', 'Only night jobs'], 0),
        q('The law set up:', ['The National Commission for Persons with Disabilities', 'A new currency', 'A football league', 'A new state'], 0)
      ]),
      m('Ask for support and raise a concern', [
        l('Reasonable support at work', 10, 'Support can be an interpreter for meetings, written notes, captions on video calls, visual fire alarms or flexible ways to communicate. Ask for what helps you do the job.', ['SUPPORT', 'INTERPRETER', 'NOTES', 'ALARM']),
        l('Write your request or concern', 12, 'Write the date, what you need or what happened, and who was there. Keep it short and factual. Send it to your manager or HR and keep a copy. If nothing changes, you can reach the Commission or a disability rights group for help.', ['WRITE', 'REQUEST', 'HR', 'COPY'])
      ], [
        q('Which is a reasonable support?', ['Captions on video calls', 'No communication', 'Removing your desk', 'Lower pay'], 0),
        q('Your written concern should be:', ['Short and factual, with dates', 'Very long and angry', 'Unsigned and undated', 'Sent to nobody'], 0),
        q('After you send a request you should:', ['Keep a copy', 'Delete it', 'Forget it', 'Tear it up'], 0)
      ])
    ]
  }
];

export interface SeedInterpreter {
  name: string;
  city: string;
  country: string;
  languages: string[];
  specialties: string[];
  hourlyRate: number;
  bio: string;
  yearsExperience: number;
  certifications: string[];
  availability: string[];
  remote: boolean;
  onsite: boolean;
  rating: number;
  ratingCount: number;
  completedJobs: number;
}

export const seedInterpreters: SeedInterpreter[] = [
  {
    name: 'Demo listing: Adaeze O.',
    city: 'Lagos',
    country: 'Nigeria',
    languages: ['Nigerian Sign Language', 'American Sign Language'],
    specialties: ['Education', 'Conference'],
    hourlyRate: 15000,
    bio: 'Sample profile that shows how an interpreter listing looks. Classroom and conference interpreting, voice and sign.',
    yearsExperience: 8,
    certifications: ['Sample certificate'],
    availability: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    remote: true,
    onsite: true,
    rating: 4.8,
    ratingCount: 21,
    completedJobs: 34
  },
  {
    name: 'Demo listing: Ibrahim K.',
    city: 'Abuja',
    country: 'Nigeria',
    languages: ['Nigerian Sign Language', 'International Sign'],
    specialties: ['Legal', 'Government'],
    hourlyRate: 20000,
    bio: 'Sample profile. Court, police station and public hearing interpreting.',
    yearsExperience: 11,
    certifications: ['Sample certificate'],
    availability: ['Mon', 'Wed', 'Fri'],
    remote: false,
    onsite: true,
    rating: 4.9,
    ratingCount: 17,
    completedJobs: 29
  },
  {
    name: 'Demo listing: Grace A.',
    city: 'Accra',
    country: 'Ghana',
    languages: ['Ghanaian Sign Language', 'American Sign Language'],
    specialties: ['Medical', 'Education'],
    hourlyRate: 12000,
    bio: 'Sample profile. Hospital appointments and parent teacher meetings.',
    yearsExperience: 5,
    certifications: [],
    availability: ['Tue', 'Thu', 'Sat'],
    remote: true,
    onsite: true,
    rating: 4.6,
    ratingCount: 9,
    completedJobs: 12
  },
  {
    name: 'Demo listing: Wanjiru M.',
    city: 'Nairobi',
    country: 'Kenya',
    languages: ['Kenyan Sign Language', 'International Sign'],
    specialties: ['Corporate', 'Media'],
    hourlyRate: 18000,
    bio: 'Sample profile. Team meetings, webinars and broadcast interpreting.',
    yearsExperience: 7,
    certifications: ['Sample certificate'],
    availability: ['Mon', 'Tue', 'Wed', 'Thu'],
    remote: true,
    onsite: false,
    rating: 4.7,
    ratingCount: 14,
    completedJobs: 22
  },
  {
    name: 'Demo listing: Tunde B.',
    city: 'Ibadan',
    country: 'Nigeria',
    languages: ['Nigerian Sign Language'],
    specialties: ['Religious', 'Community'],
    hourlyRate: 8000,
    bio: 'Sample profile. Community events, worship services and family occasions.',
    yearsExperience: 4,
    certifications: [],
    availability: ['Sat', 'Sun'],
    remote: false,
    onsite: true,
    rating: 4.5,
    ratingCount: 6,
    completedJobs: 8
  }
];
