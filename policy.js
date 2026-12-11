(function () {
    const THEME_STORAGE_KEY = "clothing_store_theme";
    const LANG_STORAGE_KEY = "clothing_store_lang";

    const TRANSLATIONS = {
        en: {
            back_to_store: "Back to Store",
            back_to_hesn: "Back to HESN STORE",
            copyright: "© 2026 HESN. All rights reserved.",
            footer_exchange_policy: "Exchange & Refund Policy",
            footer_privacy_policy: "Privacy Policy",
            footer_terms_conditions: "Terms & Conditions",

            // Exchange & Refund Policy
            exchange_page_title: "Exchange & Refund Policy - HESN STORE",
            exchange_title: "Exchange & Refund Policy",
            exchange_intro: "At HESN STORE, customer satisfaction is our priority. We want you to be happy with every purchase.",
            exchange_h_exchange: "Exchange Policy",
            exchange_ex_1: "Exchanges are accepted within 14 days of receiving your order.",
            exchange_ex_2: "Items must be unused, unworn, unwashed, and in their original condition.",
            exchange_ex_3: "Items must be returned with their original packaging and tags.",
            exchange_ex_4: "Exchanges are subject to product availability.",
            exchange_ex_5: "Customers are responsible for return shipping costs unless the item is damaged or incorrect.",
            exchange_h_refund: "Refund Policy",
            exchange_rf_1: "Refund requests are accepted within 14 days of receiving your order, subject to applicable consumer protection laws.",
            exchange_rf_2: "Refunds are processed after the returned item has been inspected and approved.",
            exchange_rf_3: "Shipping fees are non-refundable unless the return is due to an error on our part or required by applicable law.",
            exchange_rf_4: "Refund processing time may vary depending on the payment method.",
            exchange_h_damaged: "Damaged or Incorrect Items",
            exchange_damaged_text: "If you receive a damaged, defective, or incorrect item, please contact us within 48 hours of delivery with your order number and clear photos of the issue.",
            exchange_h_contact: "Contact Us",
            exchange_contact_text: "For exchange or refund requests, please contact our customer support team through our official social media pages or contact information listed on our website.",

            // Privacy Policy
            privacy_page_title: "Privacy Policy - HESN STORE",
            privacy_title: "Privacy Policy",
            privacy_intro: "At HESN STORE, we respect your privacy and are committed to protecting your personal information.",
            privacy_h_collect: "Information We Collect",
            privacy_collect_intro: "When you place an order or interact with our website, we may collect:",
            privacy_col_1: "Full name.",
            privacy_col_2: "Phone number.",
            privacy_col_3: "Email address.",
            privacy_col_4: "Shipping and delivery address.",
            privacy_col_5: "Order details and purchase history.",
            privacy_h_use: "How We Use Your Information",
            privacy_use_intro: "We use your information to:",
            privacy_use_1: "Process and deliver your orders.",
            privacy_use_2: "Contact you regarding your purchases.",
            privacy_use_3: "Provide customer support.",
            privacy_use_4: "Improve our website and shopping experience.",
            privacy_use_5: "Send promotional updates when you have agreed to receive them.",
            privacy_h_protect: "Information Protection",
            privacy_protect_text: "We take reasonable measures to protect your personal information against unauthorized access, misuse, or disclosure.",
            privacy_h_share: "Sharing Your Information",
            privacy_share_text: "We do not sell or rent your personal information. We may share necessary details with delivery companies and service providers to complete your orders.",
            privacy_h_cookies: "Cookies",
            privacy_cookies_text: "Our website may use cookies to improve your browsing experience and understand how visitors interact with our website.",
            privacy_h_rights: "Your Privacy Rights",
            privacy_rights_text: "You may contact us to request access to, correction of, or deletion of your personal information, subject to applicable legal requirements.",
            privacy_h_contact: "Contact Us",
            privacy_contact_text: "If you have any questions about this Privacy Policy, please contact HESN STORE through our official communication channels.",

            // Terms & Conditions
            terms_page_title: "Terms & Conditions - HESN STORE",
            terms_title: "Terms & Conditions",
            terms_intro: "Welcome to HESN STORE. By accessing or purchasing from our website, you agree to the following Terms & Conditions.",
            terms_h_1: "1. General",
            terms_t_1: "HESN STORE reserves the right to update or modify these terms at any time without prior notice. Continued use of our website means you accept the updated terms.",
            terms_h_2: "2. Products & Pricing",
            terms_p_1: "We aim to display accurate product descriptions, images, and prices.",
            terms_p_2: "Colors may slightly differ depending on screen settings.",
            terms_p_3: "Prices and product availability are subject to change without prior notice.",
            terms_p_4: "We reserve the right to correct pricing or product information errors.",
            terms_h_3: "3. Orders & Payments",
            terms_o_1: "All orders are subject to availability and confirmation.",
            terms_o_2: "Customers are responsible for providing accurate contact and delivery information.",
            terms_o_3: "We reserve the right to cancel orders in cases of incorrect information or suspected fraudulent activity.",
            terms_h_4: "4. Shipping & Delivery",
            terms_s_1: "Delivery times are estimates and may vary depending on location and courier availability.",
            terms_s_2: "Customers should ensure that someone is available to receive the order.",
            terms_s_3: "HESN STORE is not responsible for delays caused by circumstances beyond our reasonable control.",
            terms_h_5: "5. Exchange & Refunds",
            terms_t_5_pre: "All exchanges and refunds are subject to our ",
            terms_t_5_link: "Exchange & Refund Policy",
            terms_t_5_post: " and applicable consumer protection laws.",
            terms_h_6: "6. Intellectual Property",
            terms_t_6: "All website content, including logos, designs, images, graphics, and text, belongs to HESN STORE and may not be copied or used without permission.",
            terms_h_7: "7. Limitation of Liability",
            terms_t_7: "HESN STORE shall not be held responsible for indirect losses resulting from the use of our website, except where liability cannot legally be excluded.",
            terms_h_8: "8. Contact Information",
            terms_t_8: "For questions or assistance regarding these Terms & Conditions, please contact us through our official communication channels."
        },
        ar: {
            back_to_store: "العودة للمتجر",
            back_to_hesn: "العودة إلى HESN STORE",
            copyright: "© 2026 HESN. جميع الحقوق محفوظة.",
            footer_exchange_policy: "سياسة الاستبدال والاسترجاع",
            footer_privacy_policy: "سياسة الخصوصية",
            footer_terms_conditions: "الشروط والأحكام",

            // Exchange & Refund Policy
            exchange_page_title: "سياسة الاستبدال والاسترجاع - HESN STORE",
            exchange_title: "سياسة الاستبدال والاسترجاع",
            exchange_intro: "في HESN STORE، رضا العملاء هو أولويتنا. نريدك أن تكون سعيدًا بكل عملية شراء.",
            exchange_h_exchange: "سياسة الاستبدال",
            exchange_ex_1: "يتم قبول طلبات الاستبدال خلال 14 يومًا من استلام الطلب.",
            exchange_ex_2: "يجب أن تكون المنتجات غير مستخدمة، وغير مرتداة، وغير مغسولة، وفي حالتها الأصلية.",
            exchange_ex_3: "يجب إرجاع المنتجات بتغليفها الأصلي وبطاقاتها.",
            exchange_ex_4: "الاستبدال يخضع لتوفر المنتج.",
            exchange_ex_5: "يتحمل العميل تكلفة شحن الإرجاع ما لم يكن المنتج تالفًا أو غير صحيح.",
            exchange_h_refund: "سياسة الاسترجاع",
            exchange_rf_1: "يتم قبول طلبات الاسترجاع خلال 14 يومًا من استلام الطلب، وفقًا لقوانين حماية المستهلك المعمول بها.",
            exchange_rf_2: "تتم معالجة المبالغ المستردة بعد فحص المنتج المرتجع والموافقة عليه.",
            exchange_rf_3: "رسوم الشحن غير قابلة للاسترداد ما لم يكن الإرجاع بسبب خطأ من جانبنا أو بموجب القانون المعمول به.",
            exchange_rf_4: "قد تختلف مدة استرداد المبلغ حسب طريقة الدفع.",
            exchange_h_damaged: "المنتجات التالفة أو غير الصحيحة",
            exchange_damaged_text: "إذا استلمت منتجًا تالفًا أو معيبًا أو غير صحيح، يرجى التواصل معنا خلال 48 ساعة من الاستلام مع رقم الطلب وصور واضحة للمشكلة.",
            exchange_h_contact: "تواصل معنا",
            exchange_contact_text: "لطلبات الاستبدال أو الاسترجاع، يرجى التواصل مع فريق خدمة العملاء عبر صفحاتنا الرسمية على وسائل التواصل الاجتماعي أو بيانات الاتصال الموضحة على موقعنا.",

            // Privacy Policy
            privacy_page_title: "سياسة الخصوصية - HESN STORE",
            privacy_title: "سياسة الخصوصية",
            privacy_intro: "في HESN STORE، نحترم خصوصيتك ونلتزم بحماية معلوماتك الشخصية.",
            privacy_h_collect: "المعلومات التي نجمعها",
            privacy_collect_intro: "عند تقديم طلب أو التفاعل مع موقعنا، قد نجمع:",
            privacy_col_1: "الاسم الكامل.",
            privacy_col_2: "رقم الهاتف.",
            privacy_col_3: "عنوان البريد الإلكتروني.",
            privacy_col_4: "عنوان الشحن والتوصيل.",
            privacy_col_5: "تفاصيل الطلب وسجل المشتريات.",
            privacy_h_use: "كيف نستخدم معلوماتك",
            privacy_use_intro: "نستخدم معلوماتك من أجل:",
            privacy_use_1: "معالجة وتوصيل طلباتك.",
            privacy_use_2: "التواصل معك بخصوص مشترياتك.",
            privacy_use_3: "تقديم دعم العملاء.",
            privacy_use_4: "تحسين موقعنا وتجربة التسوق.",
            privacy_use_5: "إرسال العروض والتحديثات الترويجية عند موافقتك على استلامها.",
            privacy_h_protect: "حماية المعلومات",
            privacy_protect_text: "نتخذ تدابير معقولة لحماية معلوماتك الشخصية من الوصول غير المصرح به أو سوء الاستخدام أو الإفصاح.",
            privacy_h_share: "مشاركة معلوماتك",
            privacy_share_text: "نحن لا نبيع أو نؤجر معلوماتك الشخصية. قد نشارك التفاصيل الضرورية مع شركات التوصيل ومقدمي الخدمات لإتمام طلباتك.",
            privacy_h_cookies: "ملفات تعريف الارتباط (Cookies)",
            privacy_cookies_text: "قد يستخدم موقعنا ملفات تعريف الارتباط لتحسين تجربة التصفح وفهم كيفية تفاعل الزوار مع موقعنا.",
            privacy_h_rights: "حقوق الخصوصية الخاصة بك",
            privacy_rights_text: "يمكنك التواصل معنا لطلب الوصول إلى معلوماتك الشخصية أو تصحيحها أو حذفها، وفقًا للمتطلبات القانونية المعمول بها.",
            privacy_h_contact: "تواصل معنا",
            privacy_contact_text: "إذا كانت لديك أي أسئلة حول سياسة الخصوصية هذه، يرجى التواصل مع HESN STORE عبر قنوات الاتصال الرسمية الخاصة بنا.",

            // Terms & Conditions
            terms_page_title: "الشروط والأحكام - HESN STORE",
            terms_title: "الشروط والأحكام",
            terms_intro: "مرحبًا بك في HESN STORE. باستخدامك لموقعنا أو الشراء منه، فإنك توافق على الشروط والأحكام التالية.",
            terms_h_1: "1. عام",
            terms_t_1: "يحتفظ HESN STORE بالحق في تحديث أو تعديل هذه الشروط في أي وقت دون إشعار مسبق. استمرارك في استخدام موقعنا يعني موافقتك على الشروط المحدثة.",
            terms_h_2: "2. المنتجات والأسعار",
            terms_p_1: "نهدف إلى عرض أوصاف وصور وأسعار دقيقة للمنتجات.",
            terms_p_2: "قد تختلف الألوان قليلًا حسب إعدادات الشاشة.",
            terms_p_3: "الأسعار وتوفر المنتجات عرضة للتغيير دون إشعار مسبق.",
            terms_p_4: "نحتفظ بالحق في تصحيح أخطاء التسعير أو معلومات المنتجات.",
            terms_h_3: "3. الطلبات والمدفوعات",
            terms_o_1: "جميع الطلبات تخضع للتوفر والتأكيد.",
            terms_o_2: "يتحمل العملاء مسؤولية تقديم بيانات اتصال وتوصيل دقيقة.",
            terms_o_3: "نحتفظ بالحق في إلغاء الطلبات في حالات المعلومات غير الصحيحة أو الاشتباه في نشاط احتيالي.",
            terms_h_4: "4. الشحن والتوصيل",
            terms_s_1: "مواعيد التوصيل تقديرية وقد تختلف حسب الموقع وتوفر شركة الشحن.",
            terms_s_2: "يجب على العملاء التأكد من وجود شخص متاح لاستلام الطلب.",
            terms_s_3: "لا يتحمل HESN STORE مسؤولية التأخير الناتج عن ظروف خارجة عن سيطرتنا المعقولة.",
            terms_h_5: "5. الاستبدال والاسترجاع",
            terms_t_5_pre: "تخضع جميع عمليات الاستبدال والاسترجاع لـ ",
            terms_t_5_link: "سياسة الاستبدال والاسترجاع",
            terms_t_5_post: " الخاصة بنا وقوانين حماية المستهلك المعمول بها.",
            terms_h_6: "6. الملكية الفكرية",
            terms_t_6: "جميع محتويات الموقع، بما في ذلك الشعارات والتصاميم والصور والرسومات والنصوص، مملوكة لـ HESN STORE ولا يجوز نسخها أو استخدامها دون إذن.",
            terms_h_7: "7. تحديد المسؤولية",
            terms_t_7: "لا يتحمل HESN STORE مسؤولية الخسائر غير المباشرة الناتجة عن استخدام موقعنا، إلا في الحالات التي لا يجوز فيها استبعاد المسؤولية قانونًا.",
            terms_h_8: "8. معلومات التواصل",
            terms_t_8: "للاستفسارات أو المساعدة بخصوص هذه الشروط والأحكام، يرجى التواصل معنا عبر قنوات الاتصال الرسمية الخاصة بنا."
        }
    };

    function applySavedTheme() {
        try {
            const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
            document.body.classList.toggle("dark-theme", savedTheme === "dark");
        } catch (e) {
            // Ignore storage access errors
        }
    }

    function getSavedLanguage() {
        try {
            return localStorage.getItem(LANG_STORAGE_KEY) === "ar" ? "ar" : "en";
        } catch (e) {
            return "en";
        }
    }

    function applyLanguage(lang) {
        const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
        try {
            localStorage.setItem(LANG_STORAGE_KEY, lang);
        } catch (e) {
            // Ignore storage access errors
        }

        document.documentElement.lang = lang;
        document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
        document.body.classList.toggle("rtl", lang === "ar");

        const titleKey = document.body.dataset.pageTitleKey;
        if (titleKey && dict[titleKey]) {
            document.title = dict[titleKey];
        }

        document.querySelectorAll("[data-i18n]").forEach((el) => {
            const key = el.dataset.i18n;
            if (dict[key] !== undefined) {
                el.textContent = dict[key];
            }
        });

        const langBtn = document.getElementById("lang-toggle-btn");
        if (langBtn) {
            langBtn.textContent = lang === "en" ? "العربية" : "English";
        }

        const backArrow = document.querySelector(".policy-back-link svg");
        if (backArrow) {
            backArrow.style.transform = lang === "ar" ? "rotate(180deg)" : "";
        }
    }

    applySavedTheme();
    applyLanguage(getSavedLanguage());

    const themeToggleBtn = document.getElementById("theme-toggle");
    if (themeToggleBtn) {
        themeToggleBtn.addEventListener("click", () => {
            const isDark = document.body.classList.toggle("dark-theme");
            try {
                localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
            } catch (e) {
                // Ignore storage access errors
            }
        });
    }

    const langToggleBtn = document.getElementById("lang-toggle-btn");
    if (langToggleBtn) {
        langToggleBtn.addEventListener("click", () => {
            const nextLang = getSavedLanguage() === "en" ? "ar" : "en";
            applyLanguage(nextLang);
        });
    }
})();
