import { AppText } from '@/components/ui/AppText';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  TouchableOpacity,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  visible: boolean;
  onClose: () => void;
  styles: any;
};

export default function TermsPrivacyModal({
  visible,
  onClose,
  styles,
}: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}
          keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 20}
        >
          <View
            style={[
              styles.modalContent,
              { paddingBottom: Math.max(20, insets.bottom + 20) },
            ]}
          >
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <AppText style={styles.modalTitle}>Terms & Privacy</AppText>
              <TouchableOpacity onPress={onClose}>
                <Ionicons name="close" size={24} color="#ffffff" />
              </TouchableOpacity>
            </View>

            {/* Terms Content */}
            <ScrollView
              showsVerticalScrollIndicator
              contentContainerStyle={{ paddingBottom: 40 }}
            >
              <AppText style={styles.termsModalSectionTitle}>Privacy Policy</AppText>
              <AppText style={styles.termsModalText}>
                Last updated October 10, 2025
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                This Privacy Notice for Nostrade Inc. (operating as “Fermion Al Group”) (hereinafter also referred to as "we," "us," and/or "our"), describes how and why we might access, collect, store, use, and/or share your personal information ("process")  when you use our services more specifically described herein ("Services"), including when you:
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                - Visit our website at https://www.getmodus.io  or any website of ours that links to this Privacy Notice
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                - Download and use our mobile application (Modus - Proactive Listener), or any other application of ours that links to this Privacy Notice
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                - Use Modus . Modus ('we," "our," or "us") operates as an Al-powered meeting assistant that helps professionals across industries enhance their conversations through real-time insights, fact-checking, and contextual support. We are committed to protecting your privacy and being transparent about how we collect, use, and share information.
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                - Engage with us in other related ways, including any sales, marketing, or events
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                Questions or concerns? Reading this Privacy Notice will help you understand your privacy rights and choices. We are responsible for making decisions about how your personal information is processed. If you do not agree with our policies and practices, please do not use our Services. If you still have any questions or concerns, please contact us at info@fermionaigroup.com
                </AppText>

                <AppText style={styles.termsModalSectionTitle}>
                SUMMARY OF KEY POINTS
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                This summary provides key points from our Privacy Notice, but you can find out more details about any of these topics by clicking the link following each key point or by using our table of contents below to find the section you are looking for.
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                What personal information do we process? When you visit, use, or navigate our Services, we may process personal information depending on how you interact with us and the Services, the choices you make, and the products and features you use. Learn more about personal information you disclose to us.
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                Do we process any sensitive personal information? Some of the information may be considered "special" or "sensitive" in certain jurisdictions, for example your racial or ethnic origins, sexual orientation, and religious beliefs. We do not process sensitive personal information.
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                Do we collect any information from third parties? We do not collect any information from third parties.
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                How do we process your information? We process your information to provide, improve, and administer our Services, communicate with you, for security and fraud prevention, and to comply with law. We may also process your information for other purposes with your consent. We process your information only when we have a valid legal reason to do so. Learn more about how we process your information.
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                In what situations and with which parties do we share personal information? We may share information in specific situations and with specific third parties. Learn more about when and with whom we share your personal information.
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                How do we keep your information safe? We have adequate organizational and technical processes and procedures in place to protect your personal information.
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                However, no electronic transmission over the internet or information storage technology can be guaranteed to be 100% secure, so we cannot promise or guarantee that hackers, cybercriminals, or other unauthorized third parties will not be able to defeat our security and improperly collect, access, steal, or modify your information. Learn more about how we keep your information safe.
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                What are your rights? Depending on where you are located geographically, the applicable privacy law may mean you have certain rights regarding your personal information. Learn more about your privacy rights
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                How do you exercise your rights? The easiest way to exercise your rights is by visiting https://www.getmodus.iol, or by contacting us. We will consider and act upon any request in accordance with applicable data protection laws.
                </AppText>

                <AppText style={styles.termsModalParagraph}>
                Want to learn more about what we do with any information we collect? Review the Privacy Notice in full
                </AppText>
                <AppText style={styles.termsModalSectionTitle}>
                    TABLE OF CONTENTS
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    1. WHAT INFORMATION DO WE COLLECT?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    2. HOW DO WE PROCESS YOUR INFORMATION?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    3. WHAT LEGAL BASES DO WE RELY ON TO PROCESS YOUR PERSONAL INFORMATION?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    4. WHEN AND WITH WHOM DO WE SHARE YOUR PERSONAL INFORMATION?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    5. DO WE USE COOKIES AND OTHER TRACKING TECHNOLOGIES?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    6. DO WE OFFER ARTIFICIAL INTELLIGENCE-BASED PRODUCTS?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    7. HOW DO WE HANDLE YOUR SOCIAL LOGINS?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    8. HOW LONG DO WE KEEP YOUR INFORMATION?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    9. HOW DO WE KEEP YOUR INFORMATION SAFE?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    10. DO WE COLLECT INFORMATION FROM MINORS?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    11. WHAT ARE YOUR PRIVACY RIGHTS?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    12. CONTROLS FOR DO-NOT-TRACK FEATURES
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    13. DO UNITED STATES RESIDENTS HAVE SPECIFIC PRIVACY RIGHTS?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    14. DO OTHER REGIONS HAVE SPECIFIC PRIVACY RIGHTS?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    15. DO WE MAKE UPDATES TO THIS NOTICE?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    16. HOW CAN YOU CONTACT US ABOUT THIS NOTICE?
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    17. HOW CAN YOU REVIEW, UPDATE, OR DELETE THE DATA WE COLLECT FROM YOU?
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    1. WHAT INFORMATION DO WE COLLECT?
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    Personal information you disclose to us
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    In Short: We collect personal information that you provide to us.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    We collect personal information that you voluntarily provide to us when you register on the Services, express an interest in obtaining information about us or our products and Services, when you participate in activities on the Services, or otherwise when you contact us.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Personal Information Provided by You. The personal information that we collect depends on the context of your interactions with us and the Services, the choices you make, and the products and features you use. The personal information we collect  includes but is not limited to, the following:
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - names
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    - phone numbers
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    - email addresses
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    - usernames
                    </AppText>
                    <AppText style={styles.termsModalParagraph}>
                    - passwords
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Sensitive Information. We do not process information that a person, acting reasonably would consider sensitive this includes your racial or ethnic origins, sexual orientation, and religious beliefs .
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Payment Data. We shall collect data necessary to process your payment if you choose to make purchases, such as, your payment instrument number, and the security code associated with your payment instrument. All payment data is handled and stored by Stripe. You may find their privacy notice link(s) here: https://stripe.com/en-ca/privacy.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Social Media Login Data. We may provide you with the option to register with us using your existing social media account details, like your Facebook, X, or other social media account. If you choose to register in this way, we will collect certain profile information about you from the social media provider, as described in the section called
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    "HOW DO WE HANDLE YOUR SOCIAL LOGINS?" below.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Application Data. If you use our application(s), we also may collect the following information if you choose to provide us with access or permission:
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - Mobile Device Access. We may request access or permission to certain features from your mobile device, including your mobile device's microphone, and other features. If you wish to change our access or permissions, you may do so in your device's settings.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    This information is primarily needed to maintain the security and operation of our application(s), for troubleshooting, and for our internal analytics and reporting purposes.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    All personal information that you provide to us must be true, complete, and accurate, and you must notify us of any changes to such personal information.
                    </AppText>
                    <AppText style={styles.termsModalSectionTitle}>
                    Information automatically collected
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    In Short: Some information — including but not limited to, your Internet Protocol (IP) address and/or browser and device characteristics — is collected automatically when you visit our Services.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    We automatically collect certain information when you visit, use, or navigate the Services. This information does not reveal your specific identity (like your name or contact information) but may include device and usage information, such as your IP address, browser and device characteristics, operating system, language preferences, referring URLs, device name, country, location, information about how and when you use our Services, and other technical information. This information is primarily needed to maintain the security and operation of our Services, and for our internal analytics and reporting purposes.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Like many businesses, we also collect information through cookies and similar technologies.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    The information we collect includes:
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - Log and Usage Data. Log and usage data is service-related, diagnostic, usage, and performance information our servers automatically collect when you access or use our Services and which we record in log files. Depending on how you interact with us, this log data may include your IP address, device information, browser type, and settings and information about your activity in the Services (such as the date/time stamps associated with your usage, pages and files viewed, searches, and other actions you take such as which features you use), device event information (such as system activity, error reports (sometimes called "crash dumps"), and hardware settings).
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - Device Data. We collect device data such as information about your computer, phone, tablet, or other device you use to access the Services. Depending on the device used, this device data may include information such as your IP address (or proxy server), device and application identification numbers, location, browser type, hardware model, Internet service provider and/or mobile carrier, operating system, and system configuration information.
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    Google API
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Our use of information received from Google APIs will adhere to Google API Services User Data Policy, including the Limited Use requirements.
                    </AppText>
                    <AppText style={styles.termsModalSectionTitle}>
                    2. HOW DO WE PROCESS YOUR INFORMATION?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    In Short: We process your information to provide, improve, and administer our Services, communicate with you, for security and fraud prevention, and to comply with law. We process the personal information for the following purposes listed below. We may also process your information for other purposes only with your prior explicit consent.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    We process your personal information for a variety of reasons, depending on how you interact with our Services, including:
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - To facilitate account creation and authentication and otherwise manage user accounts. We may process your information so you can create and log in to your account, as well as keep your account in working order.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - To save or protect an individual's vital interest. We may process your information when necessary to save or protect an individual's vital interest, such as to prevent harm.
                    </AppText>
                    <AppText style={styles.termsModalSectionTitle}>
                    3. WHAT LEGAL BASES DO WE RELY ON TO PROCESS YOUR PERSONAL INFORMATION?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    In Short: We only process your personal information when we deem it is necessary and we have a valid legal reason (i.e., legal basis) to do so under applicable law, for example, with your consent, to comply with laws, to provide you with services to enter into or fulfill our contractual obligations, to protect your rights, and/or to fulfill our legitimate business interests.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    If you are located in the EU or UK, this section applies to you.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    The General Data Protection Regulation (GDPR) and UK GDPR require us to explain the valid legal bases we rely on in order to process your personal information. As such, we may rely on the following legal bases to process your personal information:
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - Consent. We may process your information if you have given us permission (i.e., consent) to use your personal information for a specific purpose. You can withdraw your consent at any time. Learn more about withdrawing your consent.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - Legal Obligations. We may process your information where we believe it is necessary for compliance with our legal obligations, such as to cooperate with a law enforcement body or regulatory agency, exercise or defend our legal rights, or disclose your information as evidence in litigation in which we are involved.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - Vital Interests. We may process your information where we believe it is necessary to protect your vital interests or the vital interests of a third party, such as situations involving potential threats to the safety of any person.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    If you are located in Canada, this section applies to you.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    We may process your information if you have given us specific permission (i.e., express consent) to use your personal information for a specific purpose, or in situations where your permission can be inferred (i.e., implied consent). You can withdraw your consent at any time.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    In some exceptional cases, we may be legally permitted, under applicable law to process your information without your consent, including, but not limited to:
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - If collection is clearly in the interests of an individual and consent cannot be obtained in a timely way;
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - For investigations and fraud detection and prevention;
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - For business transactions provided certain conditions are met;
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - If it is contained in a witness statement and the collection is necessary to assess, process, or settle an insurance claim;
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - For identifying injured, ill, or deceased persons and communicating with next of kin
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - If we have reasonable grounds to believe an individual has been, is, or may be victim of financial abuse;
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - If it is reasonable to expect collection and use with consent would compromise the availability or the accuracy of the information and the collection is reasonable for purposes related to investigating a breach of an agreement or a contravention of the laws of Canada or a province;
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - If disclosure is required to comply with a subpoena, warrant, court order, or rules of the court relating to the production of records;
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - If it was produced by an individual in the course of their employment, business, or profession and the collection is consistent with the purposes for which the information was produced;
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - If the collection is solely for journalistic, artistic, or literary purposes;
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - If the information is publicly available and is specified by the regulations and
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    - We may disclose de-identified information for approved research or statistics projects, subject to ethics oversight and confidentiality commitments
                    </AppText>
                    <AppText style={styles.termsModalSectionTitle}>
                    5. DO WE USE COOKIES AND OTHER TRACKING TECHNOLOGIES?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    In Short: We may use cookies and other tracking technologies to collect and store your information.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    We may use cookies and similar tracking technologies (like web beacons and pixels) to gather information when you interact with our Services. Some online tracking technologies help us maintain the security of our Services and your account, prevent crashes, fix bugs, save your preferences, and assist with basic site functions.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    We also permit third parties and service providers to use online tracking technologies on our Services for analytics and advertising, including to help manage and display advertisements, to tailor advertisements to your interests, or to send abandoned shopping cart reminders (depending on your communication preferences). The third parties and service providers use their technology to provide advertising about products and services tailored to your interests which may appear either on our Services or on other websites.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    To the extent these online tracking technologies are deemed to be a "sale"/"sharing" (which includes targeted advertising, as defined under the applicable laws) under applicable US state laws, you can opt out of these online tracking technologies by submitting a request as described below under section "DO UNITED STATES RESIDENTS HAVE SPECIFIC PRIVACY RIGHTS?"
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Specific information about how we use such technologies and how you can refuse certain cookies is set out in our Cookie Notice.
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    Google Analytics
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    We may share your information with Google Analytics to track and analyze the use of the Services. The Google Analytics Advertising Features that we may use include:
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Remarketing with Google Analytics, Google Analytics Demographics and Interests Reporting and Google Display Network Impressions Reporting.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    To opt out of being tracked by Google Analytics across the Services, visit https://tools.google.com/dlpage/gaoptout. You can opt out of Google Analytics Advertising Features through Ads Settings and Ad Settings for mobile apps. Other opt out means include http://optout.networkadvertising.org/and http://www.networkadvertising.org/mobile-choice.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    For more information on the privacy practices of Google, please visit the Google Privacy & Terms page.
                    </AppText>
                    <AppText style={styles.termsModalSectionTitle}>
                    7. HOW DO WE HANDLE YOUR SOCIAL LOGINS?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    In Short: If you choose to register or log in to our Services using a social media account, we have access to certain information about you.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Our Services offer you the ability to register and log in using your third-party social media account details (like your Facebook or X logins). Where you choose to do this, we will receive certain profile information about you from your social media provider.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    The profile information we receive may vary depending on the social media provider concerned, but will often include your name, email address, friends list, and profile picture, as well as other information you choose to make public on such a social media platform.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    We will use the information we receive only for the purposes that are described in this Privacy Notice or that are otherwise made clear to you on the relevant Services.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Please note that we do not control, and are not responsible for, other uses of your personal information by your third-party social media provider. We recommend that you review their privacy notice to understand how they collect, use, and share your personal information, and how you can set your privacy preferences on their sites and apps.
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    8. HOW LONG DO WE KEEP YOUR INFORMATION?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    In Short: We keep your information for as long as we deem necessary, at our sole discretion, to fulfill the purposes outlined in this Privacy Notice unless otherwise required by law.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    We will only keep your personal information for as long as it is necessary for the purposes set out in this Privacy Notice, unless a longer retention period is required or permitted by law.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    No purpose in this notice will require us keeping your personal information for longer than the period of time in which users have an account with us.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    When we have no ongoing legitimate business need to process your personal information, we will either delete or anonymize such information, or, if this is not possible, then we will securely store your personal information and isolate it from any further processing until deletion is possible.
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    9. HOW DO WE KEEP YOUR INFORMATION SAFE?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    In Short: We aim to protect your personal information through a system of organizational and technical security measures.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    We have implemented appropriate and reasonable technical and organizational security measures designed to protect the security of any personal information we process.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    However, despite our safeguards and efforts to secure your information, no electronic transmission over the Internet or information storage technology can be guaranteed to be 100% secure.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Transmission of personal information to and from our Services is at your own risk. You should only access the Services within a secure environment.
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    10. DO WE COLLECT INFORMATION FROM MINORS?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    In Short: We do not knowingly collect data from or market to children under 18 years of age.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    If we learn that personal information from users under age 18 has been collected, we will deactivate the account and take reasonable measures to promptly delete such data.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    If you become aware of any data we may have collected from children under age 18, please contact us at info@fermionaigroup.com.
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    11. WHAT ARE YOUR PRIVACY RIGHTS?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    In Short: Depending on your location, you may have certain rights regarding your personal information.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    These rights may include the right to request access, rectification, erasure, restriction, portability, and objection to processing.
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    You may also withdraw consent at any time by contacting us or updating your preferences.
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    12. CONTROLS FOR DO-NOT-TRACK FEATURES
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    At this time, we do not respond to Do-Not-Track (DNT) signals due to lack of a uniform industry standard.
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    13. DO UNITED STATES RESIDENTS HAVE SPECIFIC PRIVACY RIGHTS?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Residents of certain U.S. states may have rights to access, correct, delete, or obtain copies of personal data and opt out of certain processing.
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    14. DO OTHER REGIONS HAVE SPECIFIC PRIVACY RIGHTS?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    You may have additional rights depending on your country of residence, including Australia, New Zealand, South Africa, Canada, and the EU.
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    15. DO WE MAKE UPDATES TO THIS NOTICE?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Yes, we may update this Privacy Notice from time to time to remain compliant with applicable laws.
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    16. HOW CAN YOU CONTACT US ABOUT THIS NOTICE?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    If you have questions or comments, you may contact us at info@fermionaigroup.com or by post at:
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    Nostrade INC  
                    101 Jevlan Dr  
                    Woodbridge, Ontario L4L 8C2  
                    Canada
                    </AppText>

                    <AppText style={styles.termsModalSectionTitle}>
                    17. HOW CAN YOU REVIEW, UPDATE, OR DELETE THE DATA WE COLLECT FROM YOU?
                    </AppText>

                    <AppText style={styles.termsModalParagraph}>
                    You may request access, correction, or deletion of your personal information by visiting https://www.getmodus.io/.
                    </AppText>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
