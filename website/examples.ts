import type { Medium, Segment } from '../src/core/types.ts';

/** Tutorials written for this page. They are not copies of existing videos, articles or answers. */
export interface Example { app: string; medium: Medium; name: string; title: string; from: string; lines: Segment[] }

const at = (time: string, text: string): Segment => ({ start: time.split(':').reduce((s, n) => s * 60 + Number(n), 0), text });
const written = (...text: string[]): Segment[] => text.map((t, start) => ({ start, text: t }));

export const EXAMPLES: Example[] = [
  { app: 'nextjs', medium: 'video', name: 'Next.js video', title: 'Next.js 12: build a small blog', from: '12', lines: [
    at('0:00', "we're building a small blog in Next.js 12"),
    at('1:06', 'each post gets its own file in the pages folder'),
    at('2:31', 'we load the text with getServerSideProps'),
    at('4:12', 'to go back to the list, import useRouter from next/router'),
    at('5:47', 'the login check lives in the middleware file'),
    at('7:20', 'run next lint and fix what it finds'),
    at('8:05', 'the site address goes in publicRuntimeConfig'),
    at('9:38', 'then next export gives you a folder you can upload'),
  ] },
  { app: 'python', medium: 'answer', name: 'Python answer', title: 'How do I check every minute whether a device is online?', from: '3.7', lines: written(
    'You can do this in Python 3.7 without installing anything.',
    'Read the on/off setting with strtobool from distutils.util.',
    'Open the connection with telnetlib.Telnet(host, 23, timeout=5).',
    'Save the moment with datetime.utcnow() so the log is the same everywhere.',
    'Start it with loop = asyncio.get_event_loop() and loop.run_until_complete(check()).',
    'Put asyncio.sleep(60) at the end of the loop and it runs every minute.',
  ) },
  { app: 'mysql', medium: 'page', name: 'MySQL article', title: 'A database for your webshop in MySQL 5.7', from: '5.7', lines: written(
    'Give the shop its own account: GRANT ALL ON shop.* TO shop@localhost IDENTIFIED BY "secret".',
    'Make the table with an id INT(11) that counts up by itself.',
    'Speed up the home page with query_cache_size = 64M in my.cnf.',
    'Show the best sellers with SELECT name, position AS rank FROM bestsellers.',
    'If PHP cannot log in, switch the account to mysql_native_password.',
    'Copy everything to a file with mysqldump every night.',
  ) },
  { app: 'excel', medium: 'video', name: 'Excel video', title: 'Excel 2013: a monthly sales report', from: '2013', lines: [
    at('0:00', "in Excel 2013 we're making a sales report"),
    at('0:52', 'open the export with the text import wizard'),
    at('2:18', 'join the first and last name with the concatenate function'),
    at('3:40', 'type the total and press control shift enter'),
    at('5:03', 'right click the cell and insert a comment for your manager'),
    at('6:29', 'on the review tab choose share workbook'),
    at('7:15', 'print it on one page and you are done'),
  ] },
  { app: 'tailwind', medium: 'page', name: 'Tailwind CSS article', title: 'Style a contact form with Tailwind CSS v2', from: '2', lines: written(
    'Create the settings file with npx tailwindcss init.',
    "List your pages under purge: ['./*.html'] so the file stays small.",
    'Start your stylesheet with @tailwind base and the two lines below it.',
    'Give the form a white background with bg-white bg-opacity-75.',
    'Keep the button from shrinking with flex-shrink-0.',
    'Open the page and send yourself a message.',
  ) },
];
