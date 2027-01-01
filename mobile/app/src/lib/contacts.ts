import { Capacitor, registerPlugin } from "@capacitor/core";

import { SITE, absoluteUrl, type Person } from "@/lib/site";

/** NewContactPlugin.java, registered in MainActivity. */
type NewContact = {
  open(contact: { name: string; phone: string; company: string; address: string }): Promise<void>;
};

const NewContact = registerPlugin<NewContact>("NewContact");

/**
 * Opens the phone's own new-contact form with one person's card filled in.
 *
 * The form, not the address book: the customer presses Save there, so the app
 * needs no permission to read or write anybody's contacts.
 *
 * In a browser, which only the dev server is, the website's contact file.
 */
export async function saveContact(person: Person): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    window.open(absoluteUrl(`/cards/${person.slug}.vcf`), "_blank", "noopener");
    return;
  }

  await NewContact.open({
    name: person.name,
    phone: person.phone.replace(/\s/g, ""),
    company: SITE.name,
    address: SITE.address,
  });
}
