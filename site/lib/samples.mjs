// Fictional campaigns. Harborline Systems, Northbeam Dental and Fernway Books do not exist.
export const samples = {
  webinar: {
    label: "Webinar follow-up", platform: "Marketo", audience: 1842, sender: "Harborline Systems", owner: "Maya Fernandes",
    note: "A copied template. The replay link and the footer were lost on the way.",
    subject: "{{lead.First Name}}, your Ops Visibility recording is ready",
    content: `<p>Dear {{lead.First Name}},</p>
<p>Thanks for joining our Ops Visibility webinar. The recording covers routing exception alerts and building a weekly scorecard.</p>
<p><a href="http://harborline.example/resources/ops-webinar?utm_source=webinar&utm_medium=email&utm_campaign=2027q1_ops_webinar">Watch the replay</a></p>
<p>Want to see it with your own data? <a href="https://harborline.example/request-a-demo?utm_source=webinar&utm_medium=email">Book a 20-minute demo</a>.</p>
<p>Maya Fernandes<br>Harborline Systems</p>`,
  },
  recall: {
    label: "Check-up reminder", platform: "Marketing Cloud", audience: 5310, sender: "Northbeam Dental", owner: "Tomasz Zielinski",
    note: "Moved from another platform. One tag came along that Marketing Cloud can't read.",
    subject: "Time for your check-up, %%FirstName%%",
    content: `<p>Hi %%FirstName%%,</p>
<p>It has been six months since your last visit, *|FNAME|*. Most check-ups take 30 minutes.</p>
<p><a href="https://northbeam.example/book?utm_source=recall&utm_medium=email&utm_campaign=recall_2027_01">Book a check-up</a></p>
<p><img src="https://northbeam.example/clinic.jpg"></p>
<p><a href="%%unsub_center_url%%">Unsubscribe</a></p>`,
  },
  books: {
    label: "January picks", platform: "HubSpot", audience: 960, sender: "Fernway Books", owner: "Ines Castellanos",
    note: "Ready to go. Every tag has a default and every link is tracked.",
    subject: "Five short books for January",
    content: `<p>Hi {{ contact.firstname|default("there", true) }},</p>
<p>Our booksellers chose five short reads for the new year, each under 200 pages.</p>
<p><a href="https://fernway.example/january?utm_source=newsletter&utm_medium=email&utm_campaign=january_picks">See the list</a></p>
<p><a href="{{ unsubscribe_link }}">Unsubscribe</a></p>`,
  },
};
