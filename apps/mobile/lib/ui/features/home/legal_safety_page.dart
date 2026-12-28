import 'package:flutter/material.dart';

import '../../../app/theme.dart';

enum LegalSafetyTab { privacy, terms, childSafety }

class LegalSafetyPage extends StatefulWidget {
  const LegalSafetyPage({
    super.key,
    this.initialTab = LegalSafetyTab.privacy,
  });

  final LegalSafetyTab initialTab;

  @override
  State<LegalSafetyPage> createState() => _LegalSafetyPageState();
}

class _LegalSafetyPageState extends State<LegalSafetyPage> {
  late LegalSafetyTab _activeTab;

  @override
  void initState() {
    super.initState();
    _activeTab = widget.initialTab;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: const Text(
          'Privacy, Terms & Safety',
          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
        ),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, color: AppColors.border),
        ),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.border),
              ),
              child: Row(
                children: [
                  _TabPill(
                    label: 'Privacy',
                    selected: _activeTab == LegalSafetyTab.privacy,
                    onTap: () => setState(() => _activeTab = LegalSafetyTab.privacy),
                  ),
                  _TabPill(
                    label: 'Terms',
                    selected: _activeTab == LegalSafetyTab.terms,
                    onTap: () => setState(() => _activeTab = LegalSafetyTab.terms),
                  ),
                  _TabPill(
                    label: '18+ Safety',
                    selected: _activeTab == LegalSafetyTab.childSafety,
                    onTap: () => setState(() => _activeTab = LegalSafetyTab.childSafety),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            if (_activeTab == LegalSafetyTab.privacy)
              const _PolicyCard(
                title: 'Privacy Policy',
                subtitle: 'Effective December 2026 · CareNlove',
                badgeText: 'Zero phone number leaks',
                badgeColor: AppColors.mintDark,
                badgeBg: AppColors.mintBg,
                sections: [
                  (
                    heading: '1. What We Collect & Why',
                    body:
                        'We collect your mobile number or Google account email solely for OTP/OAuth authentication, fraud prevention, and account recovery. Your real phone number, email, and legal name are never shown to other users — only your chosen alias and handle appear publicly.',
                  ),
                  (
                    heading: '2. Live Voice & Consent Video',
                    body:
                        'Calls begin audio-first. Live video activates only after two-way mutual consent. Real-time audio and video streams are routed over encrypted WebRTC/LiveKit media channels and are not recorded for public playback.',
                  ),
                  (
                    heading: '3. Purchases, KYC & Payout Privacy',
                    body:
                        'Heart purchases on Android are processed via Google Play Billing. Host PAN and UPI payout details remain strictly private for verification and settlement processing and never appear in caller-facing screens.',
                  ),
                  (
                    heading: '4. Your Control & Account Deletion',
                    body:
                        'You can block or report any user in one tap at any time. Changing a public alias never resets an active block. You can permanently delete your account inside Me > Account Settings or at carenlove.in/delete-account.',
                  ),
                ],
              )
            else if (_activeTab == LegalSafetyTab.terms)
              const _PolicyCard(
                title: 'Terms of Use',
                subtitle: 'Respectful 18+ voice and consent video community',
                badgeText: '18+ Adults Only',
                badgeColor: AppColors.accentVioletDark,
                badgeBg: AppColors.softViolet,
                sections: [
                  (
                    heading: '1. Eligibility & Conduct',
                    body:
                        'CareNlove is strictly restricted to adults aged 18 and older. Harassment, hate speech, impersonation, non-consensual recording, nudity, or solicitation is strictly prohibited and may lead to permanent account suspension.',
                  ),
                  (
                    heading: '2. Free Preview & Per-Second Billing',
                    body:
                        'Matching and the opening 15-second intro preview allow callers to confirm audio comfort before paid per-second heart billing begins. Hosts earn transparently per connected second as displayed in Earnings.',
                  ),
                  (
                    heading: '3. Off-Platform Payments & Scams',
                    body:
                        'Never share phone numbers, UPI IDs, bank details, or external payment requests inside chats or calls. In-call text screening automatically masks accidental phone/UPI leaks to protect both parties.',
                  ),
                  (
                    heading: '4. Support & Moderation',
                    body:
                        'Users can appeal moderation decisions or request billing help anytime via Me > Help & Support or by writing to contactus@carenlove.in.',
                  ),
                ],
              )
            else
              const _PolicyCard(
                title: 'Child Safety Standards (18+ & Zero CSAE)',
                subtitle: 'Strict zero-tolerance Child Sexual Abuse and Exploitation policy',
                badgeText: 'Zero Tolerance · 18+',
                badgeColor: AppColors.danger,
                badgeBg: AppColors.coralBg,
                sections: [
                  (
                    heading: '1. Strict 18+ Age Gate',
                    body:
                        'Minors under 18 are strictly prohibited from creating accounts, calling, or hosting on CareNlove. Any suspected minor account is suspended immediately upon detection or report.',
                  ),
                  (
                    heading: '2. Zero CSAE / CSAM Tolerance',
                    body:
                        'CareNlove maintains zero tolerance for Child Sexual Abuse Material (CSAM) or Child Sexual Exploitation and Abuse (CSAE). Prohibited behavior results in immediate termination and reporting to appropriate authorities under applicable law.',
                  ),
                  (
                    heading: '3. Instant In-App Reporting & Blocking',
                    body:
                        'Every active call, call receipt, and profile provides direct Block and Report tools. Urgent safety concerns are prioritized by our moderation desk.',
                  ),
                  (
                    heading: '4. Urgent Safety Contact',
                    body:
                        'To report suspected underage users or severe safety violations outside the app, contact contactus@carenlove.in immediately or visit carenlove.in/child-safety.',
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class _TabPill extends StatelessWidget {
  const _TabPill({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 10),
          decoration: BoxDecoration(
            color: selected ? AppColors.softViolet : Colors.transparent,
            borderRadius: BorderRadius.circular(12),
          ),
          alignment: Alignment.center,
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 12.5,
              fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
              color: selected ? AppColors.accentVioletDark : AppColors.textMuted,
            ),
          ),
        ),
      ),
    );
  }
}

class _PolicyCard extends StatelessWidget {
  const _PolicyCard({
    required this.title,
    required this.subtitle,
    required this.badgeText,
    required this.badgeColor,
    required this.badgeBg,
    required this.sections,
  });

  final String title;
  final String subtitle;
  final String badgeText;
  final Color badgeColor;
  final Color badgeBg;
  final List<({String heading, String body})> sections;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(
              color: badgeBg,
              borderRadius: BorderRadius.circular(999),
            ),
            child: Text(
              badgeText,
              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: badgeColor),
            ),
          ),
          const SizedBox(height: 10),
          Text(
            title,
            style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
          ),
          const SizedBox(height: 3),
          Text(subtitle, style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
          const SizedBox(height: 16),
          for (var i = 0; i < sections.length; i++) ...[
            if (i > 0) const SizedBox(height: 14),
            Text(
              sections[i].heading,
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.primaryPlum),
            ),
            const SizedBox(height: 4),
            Text(
              sections[i].body,
              style: const TextStyle(fontSize: 12.5, height: 1.5, color: AppColors.textMuted),
            ),
          ],
        ],
      ),
    );
  }
}
