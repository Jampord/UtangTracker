# Manual QA checklist

Run once per milestone on real phones, after the milestone is deployed to a preview. Automated checks (axe in the browser tests, Lighthouse CI) don't cover these.

Phones: a real iPhone (Safari, and the Messenger in-app browser) and a real Android phone (Chrome).

| Done | Check | Date | Phone |
|---|---|---|---|
| [ ] | VoiceOver on iPhone through sign-in: every control announces its name and state | | |
| [ ] | VoiceOver on iPhone through joining a group from an invite link | | |
| [ ] | VoiceOver on iPhone through adding an expense; amounts read with their direction ("Ben owes you") | | |
| [ ] | TalkBack on Android through sign-in | | |
| [ ] | TalkBack on Android through joining a group from an invite link | | |
| [ ] | TalkBack on Android through adding an expense; amounts read with their direction | | |
| [ ] | iPhone offers the 6-digit code from Mail above the keyboard (one-time-code autofill) | | |
| [ ] | The bottom action bar clears the iPhone home indicator | | |
| [ ] | Dark mode follows the phone's setting, with no flash of the wrong theme on load | | |
| [ ] | An invite link pasted in Messenger shows the invite card: group name, member count, no member names | | |
| [ ] | At the phone's largest text size, no text is clipped and the action bar stays usable | | |
| [ ] | Record a payment with a receipt photo on both phones: the photo uploads, and the other person sees it on the payment | | |
