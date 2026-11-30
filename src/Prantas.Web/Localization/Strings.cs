namespace Prantas.Web.Localization;

/// <summary>All site copy, keyed, as (English, Greek). Brand names are not translated.</summary>
internal static class Strings
{
    public static string Get(string key, string lang) =>
        All.TryGetValue(key, out var t) ? (lang == Localizer.Greek ? t.El : t.En) : key;

    private static readonly Dictionary<string, (string En, string El)> All = new()
    {
        // page / chrome
        ["page.title"] = ("Prantas - Serious work, unserious fun", "Prantas - Σοβαρή δουλειά, χωρίς σοβαροφάνεια"),
        ["page.description"] = (
            "Prantas is an initiative bringing together software, open platforms and wellbeing projects, built with craft, warmth and a sense of humour.",
            "Η Prantas είναι μια πρωτοβουλία που φέρνει μαζί λογισμικό, ανοιχτές πλατφόρμες και έργα ευεξίας, φτιαγμένα με μεράκι, ζεστασιά και χιούμορ."),
        ["skip"] = ("Skip to content", "Μετάβαση στο περιεχόμενο"),
        ["nav.home"] = ("Prantas home", "Prantas, αρχική"),
        ["nav.label"] = ("Primary", "Κύριο μενού"),
        ["nav.what"] = ("What we do", "Τι κάνουμε"),
        ["nav.ventures"] = ("Ventures", "Έργα"),
        ["nav.how"] = ("How we work", "Πώς δουλεύουμε"),
        ["nav.about"] = ("About", "Σχετικά"),
        ["nav.hello"] = ("Say hello", "Πείτε γεια"),
        ["nav.contact"] = ("Contact", "Επικοινωνία"),
        ["lang.button"] = ("EL", "EN"),
        ["lang.label"] = ("Switch language to Greek", "Αλλαγή γλώσσας σε αγγλικά"),

        // hero
        ["hero.eyebrow"] = ("An initiative with big appetites", "Μια πρωτοβουλία με μεγάλες ορέξεις"),
        ["hero.title"] = ("We make things that are", "Φτιάχνουμε πράγματα που είναι"),
        ["hero.w1"] = ("useful", "χρήσιμα"),
        ["hero.w2"] = ("delightful", "απολαυστικά"),
        ["hero.w3"] = ("well made", "καλοφτιαγμένα"),
        ["hero.lede"] = (
            "Prantas is home to a handful of independent ventures across software, open platforms and wellbeing. Different industries, same rules: do the work properly, and enjoy it.",
            "Η Prantas στεγάζει μια χούφτα ανεξάρτητα έργα στο λογισμικό, τις ανοιχτές πλατφόρμες και την ευεξία. Διαφορετικοί χώροι, ίδιοι κανόνες: κάνουμε τη δουλειά σωστά και τη χαιρόμαστε."),
        ["hero.cta1"] = ("Meet the ventures", "Γνωρίστε τα έργα"),
        ["hero.cta2"] = ("Start a conversation", "Ξεκινήστε μια κουβέντα"),
        ["hero.sticker1"] = ("Est. 2021", "Από το 2021"),
        ["hero.sticker2"] = ("{0} ventures, 2 siblings", "{0} έργα, 2 αδέλφια"),
        ["marquee"] = (
            "Software|Open source|Federation|Learning|Wellness|Writing|Movement|Money",
            "Λογισμικό|Ανοιχτός κώδικας|Ομοσπονδία|Μάθηση|Ευεξία|Γραφή|Κίνηση|Χρήματα"),

        // what we do
        ["what.eyebrow"] = ("What we do", "Τι κάνουμε"),
        ["what.title"] = ("Three ways we help people", "Τρεις τρόποι να βοηθάμε ανθρώπους"),
        ["svc.software.title"] = ("Software", "Λογισμικό"),
        ["svc.software.text"] = (
            "Tools and apps that make everyday life a bit less fiddly, built to last and pleasant to use.",
            "Εργαλεία και εφαρμογές που κάνουν την καθημερινότητα λιγότερο μπερδεμένη, φτιαγμένα να αντέχουν και ευχάριστα στη χρήση."),
        ["svc.platforms.title"] = ("Open platforms", "Ανοιχτές πλατφόρμες"),
        ["svc.platforms.text"] = (
            "Software that is easy to install, easy to own and plays nicely with others. Named after filoxenia, the Greek art of hospitality.",
            "Λογισμικό που στήνεται εύκολα, μένει δικό σου και συνεργάζεται με τα υπόλοιπα. Εμπνευσμένο από τη φιλοξενία, την ελληνική τέχνη της υποδοχής."),
        ["svc.wellbeing.title"] = ("Wellbeing", "Ευεξία"),
        ["svc.wellbeing.text"] = (
            "Movement, recovery and healthy habits, delivered by people who actually practise them.",
            "Κίνηση, αποκατάσταση και υγιεινές συνήθειες, από ανθρώπους που πραγματικά τις εφαρμόζουν."),

        // ventures
        ["ventures.eyebrow"] = ("Ventures", "Τα έργα μας"),
        ["ventures.title"] = ("The family business, literally", "Η οικογενειακή μας επιχείρηση, κυριολεκτικά"),
        ["ventures.sub"] = (
            "Each venture runs on its own, with its own personality. Pick a favourite.",
            "Κάθε έργο είναι αυτόνομο, με τη δική του προσωπικότητα. Διαλέξτε το αγαπημένο σας."),
        ["ventures.soon"] = ("Coming soon", "Σύντομα"),
        ["ventures.visit"] = ("Visit {0} (opens in a new tab)", "Επίσκεψη στο {0} (ανοίγει σε νέα καρτέλα)"),
        ["ventures.soonLabel"] = ("{0} is coming soon", "Το {0} έρχεται σύντομα"),
        ["owner.yanis"] = ("with Yanis", "με τον Γιάννη"),
        ["owner.eftichia"] = ("with Eftichia", "με την Ευτυχία"),
        ["owner.prantas"] = ("by Prantas", "από την Prantas"),
        ["v.eutuxia.tag"] = ("Social Networks", "Κοινωνικά Δίκτυα"),
        ["v.eutuxia.text"] = ("Lifestyle and wellness content for a happier, healthier you.", "Περιεχόμενο lifestyle και ευεξίας για πιο χαρούμενη και υγιή ζωή."),
        ["v.yaniswrites.tag"] = ("Writing", "Συγγραφή"),
        ["v.yaniswrites.text"] = (
            "Personal blog and essays on software, life and everything between.",
            "Προσωπικό blog και δοκίμια για το λογισμικό, τη ζωή και ό,τι υπάρχει ανάμεσα."),
        ["v.uncut.tag"] = ("Social Networks", "Κοινωνικά Δίκτυα"),
        ["v.uncut.text"] = (
            "Behind the scenes and everyday photography, straight from Instagram.",
            "Παρασκήνιο και καθημερινή φωτογραφία, κατευθείαν από το Instagram."),
        ["v.filoxenio.tag"] = ("Initiative", "Πρωτοβουλία"),
        ["v.filoxenio.text"] = (
            "Think WordPress, but federated and effortless to install. Free open source software at filoxenio.org, with a commercial offering at filoxenio.com.",
            "Σκεφτείτε WordPress, αλλά federated και απίστευτα εύκολο στην εγκατάσταση. Δωρεάν λογισμικό ανοιχτού κώδικα στο filoxenio.org και εμπορική προσφορά στο filoxenio.com."),
        ["v.yamma.tag"] = ("Software", "Λογισμικό"),
        ["v.yamma.text"] = (
            "Yet Another MoneyManagement App. Tracks spending and helps savings grow.",
            "Yet Another MoneyManagement App. Καταγράφει τα έξοδα και βοηθά τις αποταμιεύσεις να μεγαλώνουν."),
        ["v.sap.tag"] = ("Learning", "Μάθηση"),
        ["v.sap.text"] = (
            "Big ideas explained simply: animated videos and courses in Greek, and a community to learn together. Greek only.",
            "Μεγάλες ιδέες, εξηγημένες απλά: animated βίντεο και μαθήματα στα ελληνικά, και μια κοινότητα για να μαθαίνουμε μαζί."),
        ["v.id.tag"] = ("Identity", "Ταυτότητα"),
        ["v.id.text"] = (
            "One secure sign-in for every Prantas venture. Create your account once and use it everywhere. Not open to the public yet.",
            "Μία ασφαλής σύνδεση για κάθε έργο της Prantas. Δημιουργήστε τον λογαριασμό σας μία φορά και χρησιμοποιήστε τον παντού. Δεν είναι ακόμη ανοιχτό στο κοινό."),
        ["v.physio.tag"] = ("Health", "Υγεία"),
        ["v.physio.text"] = (
            "One-on-one physiotherapy sessions for recovery and movement.",
            "Ατομικές συνεδρίες φυσικοθεραπείας για αποκατάσταση και κίνηση."),

        // how we work
        ["how.eyebrow"] = ("How we work", "Πώς δουλεύουμε"),
        ["how.title"] = ("A few opinions we hold strongly", "Μερικές απόψεις που υποστηρίζουμε σθεναρά"),
        ["p1.title"] = ("Small on purpose", "Μικροί από επιλογή"),
        ["p1.text"] = (
            "Fewer people, fewer meetings, faster decisions. We would rather be great at five things than average at fifty.",
            "Λιγότεροι άνθρωποι, λιγότερες συναντήσεις, ταχύτερες αποφάσεις. Προτιμάμε να είμαστε εξαιρετικοί σε πέντε πράγματα παρά μέτριοι σε πενήντα."),
        ["p2.title"] = ("Craft over hype", "Τέχνη πάνω από εντυπωσιασμό"),
        ["p2.text"] = (
            "We build the unglamorous parts properly. Nobody celebrates good error messages, but everybody notices bad ones.",
            "Φτιάχνουμε σωστά τα άχαρα κομμάτια. Κανείς δεν πανηγυρίζει για καλά μηνύματα σφάλματος, αλλά όλοι προσέχουν τα κακά."),
        ["p3.title"] = ("Warmth is a feature", "Η ζεστασιά είναι χαρακτηριστικό"),
        ["p3.text"] = (
            "Every project is a conversation with a real person. We try to leave them better off than we found them.",
            "Κάθε έργο είναι μια κουβέντα με έναν πραγματικό άνθρωπο. Προσπαθούμε να τον αφήνουμε καλύτερα από ό,τι τον βρήκαμε."),
        ["p4.title"] = ("Play is allowed", "Το παιχνίδι επιτρέπεται"),
        ["p4.text"] = (
            "Taking the work seriously does not require taking ourselves seriously. Expect the occasional joke.",
            "Το να παίρνουμε τη δουλειά στα σοβαρά δεν σημαίνει ότι παίρνουμε στα σοβαρά τον εαυτό μας. Περιμένετε και κανένα αστείο."),

        // stats
        ["stat1"] = ("ventures and counting", "έργα και ο αριθμός μεγαλώνει"),
        ["stat2"] = ("siblings, zero committees", "αδέλφια, μηδέν επιτροπές"),
        ["stat3"] = ("independent", "ανεξάρτητοι"),
        ["stat4"] = ("cups of coffee", "φλιτζάνια καφέ"),

        // about
        ["about.eyebrow"] = ("About", "Σχετικά"),
        ["about.title"] = ("Two people, a wealth of creations", "Δύο άνθρωποι, μια πληθώρα δημιουργημάτων"),
        ["about.p1"] = (
            "Prantas started as a place to keep a growing pile of ideas in one spot. Yanis builds software and writes about it. Eftichia looks after bodies and minds, online and in person. Together, as brother and sister, we run projects that share a belief: good work does not have to be joyless.",
            "Η Prantas ξεκίνησε ως ένας χώρος για να μαζεύουμε σε ένα μέρος έναν σωρό από ιδέες. Ο Γιάννης φτιάχνει λογισμικό και γράφει γι’ αυτό. Η Ευτυχία φροντίζει σώματα και μυαλά, online και δια ζώσης. Μαζί, ως αδελφός και αδελφή, τρέχουμε έργα που μοιράζονται μια πεποίθηση: η καλή δουλειά δεν χρειάζεται να είναι χωρίς ευχαρίστηση."),
        ["about.p2"] = (
            "We stay small on purpose. It keeps us close to the people we serve and lets us say yes to the interesting things.",
            "Μένουμε μικροί επίτηδες. Έτσι μένουμε κοντά στους ανθρώπους που υπηρετούμε και λέμε ναι στα ενδιαφέροντα πράγματα."),

        // contact + footer
        ["cta.title"] = ("Got an idea, a question, or a very good joke?", "Έχετε μια ιδέα, μια ερώτηση ή ένα πολύ καλό αστείο;"),
        ["cta.text"] = ("We read everything and reply to most of it.", "Τα διαβάζουμε όλα και απαντάμε στα περισσότερα."),
        ["footer.copy"] = ("© 2021-{0} Prantas.", "© 2021-{0} Prantas."),
        ["footer.made"] = ("Made with", "Φτιαγμένο με"),
        ["footer.love"] = ("love", "αγάπη"),
        ["footer.in"] = ("in Greece", "στην Ελλάδα"),
        ["footer.version"] = ("Version {0} release notes (opens in a new tab)", "Σημειώσεις έκδοσης {0} (ανοίγει σε νέα καρτέλα)"),

        // 404
        ["nf.title"] = ("Prantas - Lost in space", "Prantas - Χαμένοι στο διάστημα"),
        ["nf.text"] = ("This page wandered off. It happens to the best of us.", "Αυτή η σελίδα χάθηκε. Συμβαίνει στους καλύτερους."),
        ["nf.home"] = ("Take me home", "Επιστροφή στην αρχική"),
    };
}
