package com.almadinajeweller.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import android.provider.ContactsContract.Intents.Insert;
import android.provider.ContactsContract.RawContacts;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens the phone's own new-contact form, filled in with a visiting card.
 *
 * A form rather than a write. The customer sees what is being added and
 * presses Save in their own Contacts app, so this app asks for no permission
 * and never sees the address book.
 */
@CapacitorPlugin(name = "NewContact")
public class NewContactPlugin extends Plugin {

    @PluginMethod
    public void open(PluginCall call) {
        Intent form = new Intent(Insert.ACTION)
            .setType(RawContacts.CONTENT_TYPE)
            .putExtra(Insert.NAME, call.getString("name"))
            .putExtra(Insert.PHONE, call.getString("phone"))
            .putExtra(Insert.PHONE_TYPE, Phone.TYPE_MOBILE)
            .putExtra(Insert.COMPANY, call.getString("company"))
            .putExtra(Insert.POSTAL, call.getString("address"))
            // Back here once it is saved, instead of on to the contact's page.
            .putExtra("finishActivityOnSaveCompleted", true);

        try {
            getActivity().startActivity(form);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("No contacts app on this phone");
        }
    }
}
