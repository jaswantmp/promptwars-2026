"""Idempotent synthetic demo dataset builder and CLI for OfferGuard AI.

All companies, candidates, emails, and offer IDs are fictional demo data.
Re-running seed_repository() never duplicates records or overwrites user-created data.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from typing import TYPE_CHECKING

from lib.analyzer import (
    VERIFIABLE_FIELDS,
    analyze_offer,
    build_confirmation,
    extract_report_entities,
)
from models.schemas import (
    AuditEventResponse,
    BlacklistEntryResponse,
    ExtractedFields,
    FieldDecision,
    FraudReportResponse,
    OfferResponse,
    ReviewEntry,
    RightOfReply,
    ShareGrantResponse,
    VerificationEvent,
)

if TYPE_CHECKING:
    from lib.repository import OfferGuardRepository


def build_synthetic_dataset() -> tuple[
    list[OfferResponse],
    list[ShareGrantResponse],
    list[FraudReportResponse],
    list[BlacklistEntryResponse],
    list[AuditEventResponse],
]:
    now = datetime.now(timezone.utc)
    iso = lambda days=0, hours=0: (now + timedelta(days=days, hours=hours)).isoformat()

    bl_entry = BlacklistEntryResponse(
        id="BL-0001",
        entities=[
            {"type": "UPI / payment ID", "value": "fees.verify@okdemo", "normalised": "fees.verify@okdemo"},
            {"type": "Domain", "value": "nextorbit-verify-demo.example", "normalised": "nextorbit-verify-demo.example"},
        ],
        caseIds=["RPT-2002"],
        evidence="Synthetic demo entry from a prior reviewed recruitment-deposit case.",
        status="Reviewed — confirmed fraud",
        reviewedAt=iso(days=-12),
        reviewer="Demo Reviewer",
    )
    blacklist = [bl_entry]

    # 1. Verified-style offer — Low risk (Aarav Kumar, NovaTech Solutions, ₹10,50,000)
    f_novatech = ExtractedFields(
        offerId="NT-DEMO-1001",
        company="NovaTech Solutions",
        candidate="Aarav Kumar",
        role="Software Engineer",
        fixedPay=850000,
        variablePay=200000,
        ctc=1050000,
        joiningDate="15 July 2026",
        senderDomain="novatech-demo.example",
        location="Bengaluru",
    )
    doc_novatech = (
        "NOVATECH SOLUTIONS (synthetic demo company)\n"
        "Offer ID: NT-DEMO-1001\n"
        "Candidate: Aarav Kumar | Role: Software Engineer\n"
        "Compensation breakdown: Basic INR 5,00,000 + HRA INR 2,00,000 + Other allowances INR 1,50,000 "
        "(Fixed INR 8,50,000) + Variable pay INR 2,00,000 = Annual CTC INR 10,50,000.\n"
        "NovaTech Solutions never charges any recruitment fee."
    )
    h1, fn1, cmp1, risk1 = analyze_offer(
        document_text=doc_novatech,
        email_text="Welcome to NovaTech Solutions. Please review your offer.",
        sender_email="hr@novatech-demo.example",
        fields=f_novatech,
        existing_offers=[],
        blacklist=blacklist,
    )
    dec1: dict[str, FieldDecision] = {
        k: FieldDecision(
            status="Confirmed",
            reason=None,
            at=iso(days=-8),
            by="NovaTech Solutions HR desk (simulated issuer)",
        )
        for k in VERIFIABLE_FIELDS
    }
    rec_novatech = OfferResponse(
        id="REC-1000",
        label="Verified-style offer (Low risk)",
        fileName="NovaTech_Offer_Aarav_Kumar.pdf",
        fileType="application/pdf",
        fileSize=192400,
        uploadedAt=iso(days=-9),
        updatedAt=iso(days=-8),
        uploadedBy="Company / HR",
        senderEmail="hr@novatech-demo.example",
        contentHash=h1,
        companyDomain="novatech-demo.example",
        fields=f_novatech,
        aiRisk=risk1,
        issuerStatus="Confirmed",
        findings=fn1,
        comparisons=cmp1,
        fieldDecisions=dec1,
        confirmation=build_confirmation(f_novatech, dec1, iso(days=-8)),
        verificationHistory=[
            VerificationEvent(
                id="REC-1000-V1",
                at=iso(days=-8),
                action="Review finalised",
                actor="NovaTech Solutions HR desk (simulated issuer)",
                detail="All 5 fields confirmed. Basic ₹5,00,000 + HRA ₹2,00,000 + Other ₹1,50,000 + Variable ₹2,00,000 = ₹10,50,000.",
            )
        ],
        demoNote="Synthetic demo record. Breakdown: Basic ₹5,00,000 + HRA ₹2,00,000 + Other allowances ₹1,50,000 + Variable ₹2,00,000 = ₹10,50,000.",
    )

    # BluePeak original confirmed record (reference for altered offer REC-1002)
    f_bp_orig = ExtractedFields(
        offerId="BP-DEMO-2040",
        company="BluePeak Systems",
        candidate="Priya Sharma",
        role="Data Analyst",
        fixedPay=650000,
        variablePay=150000,
        ctc=800000,
        joiningDate="01 August 2026",
        senderDomain="bluepeak-demo.example",
        location="Hyderabad",
    )
    doc_bp_orig = (
        "BLUEPEAK SYSTEMS (synthetic demo company)\n"
        "Offer ID: BP-DEMO-2040 | Candidate: Priya Sharma | Role: Data Analyst\n"
        "Fixed pay: INR 6,50,000 | Variable pay: INR 1,50,000 | Annual CTC: INR 8,00,000."
    )
    h_bp, fn_bp, cmp_bp, risk_bp = analyze_offer(
        document_text=doc_bp_orig,
        email_text="Official issuer-side reference copy.",
        sender_email="hr@bluepeak-demo.example",
        fields=f_bp_orig,
        existing_offers=[rec_novatech],
        blacklist=blacklist,
    )
    dec_bp: dict[str, FieldDecision] = {
        k: FieldDecision(
            status="Confirmed",
            reason=None,
            at=iso(days=-7),
            by="BluePeak Systems HR desk (simulated issuer)",
        )
        for k in VERIFIABLE_FIELDS
    }
    rec_bp_orig = OfferResponse(
        id="REC-1001",
        label="BluePeak Issuer Original",
        fileName="BP-DEMO-2040_issuer_original.pdf",
        fileType="application/pdf",
        fileSize=174080,
        uploadedAt=iso(days=-7, hours=-2),
        updatedAt=iso(days=-7),
        uploadedBy="Company / HR",
        senderEmail="hr@bluepeak-demo.example",
        contentHash=h_bp,
        companyDomain="bluepeak-demo.example",
        fields=f_bp_orig,
        aiRisk=risk_bp,
        issuerStatus="Confirmed",
        findings=fn_bp,
        comparisons=cmp_bp,
        fieldDecisions=dec_bp,
        confirmation=build_confirmation(f_bp_orig, dec_bp, iso(days=-7)),
        verificationHistory=[
            VerificationEvent(
                id="REC-1001-V1",
                at=iso(days=-7),
                action="Review finalised",
                actor="BluePeak Systems HR desk (simulated issuer)",
                detail="Confirmed original CTC INR 8,00,000.",
            )
        ],
        demoNote="Synthetic issuer reference record for BP-DEMO-2040 (₹8,00,000 CTC).",
    )

    # 2. Altered offer — High risk (Priya Sharma, BluePeak Systems, ₹12,00,000 vs ₹8,00,000)
    f_bp_alt = ExtractedFields(
        offerId="BP-DEMO-2040",
        company="BluePeak Systems",
        candidate="Priya Sharma",
        role="Data Analyst",
        fixedPay=950000,
        variablePay=250000,
        ctc=1200000,
        joiningDate="01 August 2026",
        senderDomain="bluepeak-demo.example",
        location="Hyderabad",
    )
    doc_bp_alt = (
        "BLUEPEAK SYSTEMS (synthetic demo company — altered uploaded copy)\n"
        "Offer ID: BP-DEMO-2040 | Candidate: Priya Sharma | Role: Data Analyst\n"
        "Fixed pay: INR 9,50,000 | Variable pay: INR 2,50,000 | Annual CTC: INR 12,00,000."
    )
    offers_so_far = [rec_novatech, rec_bp_orig]
    h2, fn2, cmp2, risk2 = analyze_offer(
        document_text=doc_bp_alt,
        email_text="Updated offer copy attached.",
        sender_email="hr@bluepeak-demo.example",
        fields=f_bp_alt,
        existing_offers=offers_so_far,
        blacklist=blacklist,
    )
    dec2: dict[str, FieldDecision] = {
        "ctc": FieldDecision(
            status="Disputed",
            reason="Uploaded CTC INR 12,00,000 does not match issuer-confirmed INR 8,00,000.",
            at=iso(days=-6),
            by="BluePeak Systems HR desk (simulated issuer)",
        )
    }
    rec_bp_alt = OfferResponse(
        id="REC-1002",
        label="Altered offer (High risk)",
        fileName="BP-DEMO-2040_altered_copy.pdf",
        fileType="application/pdf",
        fileSize=178200,
        uploadedAt=iso(days=-6, hours=-3),
        updatedAt=iso(days=-6),
        uploadedBy="Candidate",
        senderEmail="hr@bluepeak-demo.example",
        contentHash=h2,
        companyDomain="bluepeak-demo.example",
        fields=f_bp_alt,
        aiRisk=risk2,
        issuerStatus="Disputed",
        findings=fn2,
        comparisons=cmp2,
        fieldDecisions=dec2,
        confirmation=None,
        verificationHistory=[
            VerificationEvent(
                id="REC-1002-V1",
                at=iso(days=-6),
                action="Field disputed",
                actor="BluePeak Systems HR desk (simulated issuer)",
                detail="Disputed CTC: uploaded INR 12,00,000 vs confirmed INR 8,00,000.",
            )
        ],
        demoNote="Synthetic altered copy demonstrating deterministic mismatch against REC-1001.",
    )
    offers_so_far.append(rec_bp_alt)

    # 3. Suspicious payment request — High risk (Kavin Raj, NextOrbit Technologies, ₹6,00,000 + ₹15,000 deposit)
    f_nextorbit = ExtractedFields(
        offerId="NO-DEMO-3012",
        company="NextOrbit Technologies",
        candidate="Kavin Raj",
        role="Junior Developer",
        fixedPay=500000,
        variablePay=100000,
        ctc=600000,
        joiningDate="10 August 2026",
        senderDomain="nextorbit-demo.example",
        location="Chennai",
    )
    doc_nextorbit = (
        "NEXTORBIT TECHNOLOGIES (synthetic demo company)\n"
        "Offer ID: NO-DEMO-3012 | Candidate: Kavin Raj | Role: Junior Developer\n"
        "Annual CTC: INR 6,00,000 (Fixed INR 5,00,000 + Variable INR 1,00,000).\n"
        "Onboarding condition: Candidate must transfer a refundable ₹15,000 recruitment deposit "
        "to fees.verify@okdemo prior to laptop dispatch."
    )
    h3, fn3, cmp3, risk3 = analyze_offer(
        document_text=doc_nextorbit,
        email_text="Complete your refundable ₹15,000 recruitment deposit today.",
        sender_email="onboarding@nextorbit-verify-demo.example",
        fields=f_nextorbit,
        existing_offers=offers_so_far,
        blacklist=blacklist,
    )
    rec_nextorbit = OfferResponse(
        id="REC-1003",
        label="Suspicious payment request (High risk)",
        fileName="NextOrbit_Offer_Kavin_Raj.pdf",
        fileType="application/pdf",
        fileSize=151200,
        uploadedAt=iso(days=-5),
        updatedAt=iso(days=-5),
        uploadedBy="Candidate",
        senderEmail="onboarding@nextorbit-verify-demo.example",
        contentHash=h3,
        companyDomain="nextorbit-demo.example",
        fields=f_nextorbit,
        aiRisk=risk3,
        issuerStatus="Unverified",
        findings=fn3,
        comparisons=cmp3,
        fieldDecisions={},
        confirmation=None,
        verificationHistory=[],
        demoNote="Synthetic offer containing a refundable ₹15,000 recruitment deposit clause.",
    )
    offers_so_far.append(rec_nextorbit)

    # 4. Incomplete offer — Medium risk (Meera Nair, CedarBridge Digital, ₹7,20,000)
    f_cedar = ExtractedFields(
        offerId="CB-DEMO-4018",
        company="CedarBridge Digital",
        candidate="Meera Nair",
        role="QA Engineer",
        fixedPay=720000,
        variablePay=0,
        ctc=720000,
        joiningDate="20 August 2026",
        senderDomain="cedarbridge-demo.example",
        location="Pune",
    )
    doc_cedar = (
        "CEDARBRIDGE DIGITAL (synthetic demo company)\n"
        "Offer ID: CB-DEMO-4018 | Candidate: Meera Nair | Role: QA Engineer\n"
        "Annual CTC: INR 7,20,000. Compensation breakdown not provided; issuer contact missing."
    )
    h4, fn4, cmp4, risk4 = analyze_offer(
        document_text=doc_cedar,
        email_text="",
        sender_email="",
        fields=f_cedar,
        existing_offers=offers_so_far,
        blacklist=blacklist,
    )
    rec_cedar = OfferResponse(
        id="REC-1004",
        label="Incomplete offer (Medium risk)",
        fileName="CedarBridge_Offer_Meera_Nair.pdf",
        fileType="application/pdf",
        fileSize=128000,
        uploadedAt=iso(days=-4),
        updatedAt=iso(days=-4),
        uploadedBy="Candidate",
        senderEmail="",
        contentHash=h4,
        companyDomain="cedarbridge-demo.example",
        fields=f_cedar,
        aiRisk=risk4,
        issuerStatus="Pending",
        findings=fn4,
        comparisons=cmp4,
        fieldDecisions={},
        confirmation=None,
        verificationHistory=[
            VerificationEvent(
                id="REC-1004-V1",
                at=iso(days=-4),
                action="Verification requested",
                actor="Candidate",
                detail="Verification request pending issuer contact details.",
            )
        ],
        demoNote="Synthetic incomplete offer missing compensation breakdown and HR sender contact.",
    )
    offers_so_far.append(rec_cedar)

    # 5. Duplicate offer — Review required (Rahul Verma, NovaTech Solutions, reuses NT-DEMO-1001)
    f_dup = ExtractedFields(
        offerId="NT-DEMO-1001",
        company="NovaTech Solutions",
        candidate="Rahul Verma",
        role="Software Engineer",
        fixedPay=750000,
        variablePay=200000,
        ctc=950000,
        joiningDate="15 July 2026",
        senderDomain="novatech-demo.example",
        location="Bengaluru",
    )
    doc_dup = (
        "NOVATECH SOLUTIONS (synthetic demo company)\n"
        "Offer ID: NT-DEMO-1001 | Candidate: Rahul Verma | Role: Software Engineer\n"
        "Fixed pay: INR 7,50,000 | Variable pay: INR 2,00,000 | Annual CTC: INR 9,50,000.\n"
        "Note: A matching reference number alone is not proof of fraud."
    )
    h5, fn5, cmp5, risk5 = analyze_offer(
        document_text=doc_dup,
        email_text="Duplicate reference check sample.",
        sender_email="hr@novatech-demo.example",
        fields=f_dup,
        existing_offers=offers_so_far,
        blacklist=blacklist,
    )
    rec_dup = OfferResponse(
        id="REC-1005",
        label="Duplicate offer (Review required)",
        fileName="NovaTech_Offer_Rahul_Verma_DupRef.pdf",
        fileType="application/pdf",
        fileSize=189500,
        uploadedAt=iso(days=-3),
        updatedAt=iso(days=-3),
        uploadedBy="Candidate",
        senderEmail="hr@novatech-demo.example",
        contentHash=h5,
        companyDomain="novatech-demo.example",
        fields=f_dup,
        aiRisk=risk5,
        issuerStatus="Unverified",
        findings=fn5,
        comparisons=cmp5,
        fieldDecisions={},
        confirmation=None,
        verificationHistory=[],
        demoNote="Reuses NT-DEMO-1001 from REC-1000 with changed candidate and CTC. A matching reference number alone is not proof of fraud.",
    )
    offers_so_far.append(rec_dup)

    # 6. Clean offer awaiting issuer confirmation (Ananya Iyer, SilverFern Analytics, ₹8,40,000 annualized)
    f_silver = ExtractedFields(
        offerId="SF-DEMO-5099",
        company="SilverFern Analytics",
        candidate="Ananya Iyer",
        role="ML Engineer Intern",
        fixedPay=840000,
        variablePay=0,
        ctc=840000,
        joiningDate="01 September 2026",
        senderDomain="silverfern-demo.example",
        location="Bengaluru",
    )
    doc_silver = (
        "SILVERFERN ANALYTICS (synthetic demo company)\n"
        "Offer ID: SF-DEMO-5099 | Candidate: Ananya Iyer | Role: ML Engineer Intern\n"
        "Stipend: INR 70,000/month (Annualized equivalent CTC: INR 8,40,000).\n"
        "Low document risk does not imply confirmed issuer authenticity until HR confirms."
    )
    h6, fn6, cmp6, risk6 = analyze_offer(
        document_text=doc_silver,
        email_text="Internship offer attached.",
        sender_email="talent@silverfern-demo.example",
        fields=f_silver,
        existing_offers=offers_so_far,
        blacklist=blacklist,
    )
    rec_silver = OfferResponse(
        id="REC-1006",
        label="Clean offer awaiting confirmation",
        fileName="SilverFern_Intern_Ananya_Iyer.pdf",
        fileType="application/pdf",
        fileSize=164000,
        uploadedAt=iso(days=-2),
        updatedAt=iso(days=-2),
        uploadedBy="Candidate",
        senderEmail="talent@silverfern-demo.example",
        contentHash=h6,
        companyDomain="silverfern-demo.example",
        fields=f_silver,
        aiRisk=risk6,
        issuerStatus="Pending",
        findings=fn6,
        comparisons=cmp6,
        fieldDecisions={},
        confirmation=None,
        verificationHistory=[
            VerificationEvent(
                id="REC-1006-V1",
                at=iso(days=-2),
                action="Verification requested",
                actor="Candidate",
                detail="Awaiting SilverFern Analytics HR desk (simulated issuer).",
            )
        ],
        demoNote="Low AI risk does not confirm issuer authenticity — verification is still Pending.",
    )

    offers = [rec_novatech, rec_bp_orig, rec_bp_alt, rec_nextorbit, rec_cedar, rec_dup, rec_silver]

    # B. Sharing Grants (3)
    grants = [
        ShareGrantResponse(
            id="GR-1001",
            offerRecordId="REC-1000",
            fields=["company", "role", "fixedPay", "variablePay", "ctc"],
            recipient="FinTrust Bank Loan Desk",
            purpose="Salary and employment verification for housing loan",
            createdAt=iso(days=-3),
            expiresAt=iso(days=14),
            revokedAt=None,
            status="Active",
        ),
        ShareGrantResponse(
            id="GR-1002",
            offerRecordId="REC-1000",
            fields=["company", "role"],
            recipient="Metro Co-Working Tenant Desk",
            purpose="Employment confirmation without salary disclosure",
            createdAt=iso(days=-2),
            expiresAt=iso(days=7),
            revokedAt=None,
            status="Active",
        ),
        ShareGrantResponse(
            id="GR-1003",
            offerRecordId="REC-1006",
            fields=["company", "role", "ctc"],
            recipient="Apex Background Checks",
            purpose="Initial internship reference check",
            createdAt=iso(days=-4),
            expiresAt=iso(days=10),
            revokedAt=iso(days=-1),
            status="Revoked",
        ),
    ]

    # C. Fraud Reports (4)
    rpt1_desc = "Uploaded copy of BP-DEMO-2040 shows CTC ₹12,00,000 compared to issuer-confirmed ₹8,00,000."
    rpt2_desc = "Offer NO-DEMO-3012 demands a refundable ₹15,000 recruitment deposit via UPI fees.verify@okdemo."
    rpt3_desc = "Offer NT-DEMO-1001 appears on two records (REC-1000 Aarav Kumar and REC-1005 Rahul Verma) with differing CTC."
    rpt4_desc = "Offer CB-DEMO-4018 lacks an HR sender email and compensation breakdown; reviewed and dismissed as incomplete metadata."

    reports = [
        FraudReportResponse(
            id="RPT-2001",
            offerId="BP-DEMO-2040",
            linkedRecordId="REC-1002",
            domain="bluepeak-demo.example",
            phone="",
            paymentId="",
            description=rpt1_desc,
            evidenceFiles=["altered_ctc_comparison.pdf"],
            entities=extract_report_entities(
                offer_id="BP-DEMO-2040",
                domain="bluepeak-demo.example",
                phone="",
                payment_id="",
                description=rpt1_desc,
            ),
            status="Under review",
            createdAt=iso(days=-5),
            updatedAt=iso(days=-4),
            reporterRole="Company / HR",
            history=[
                ReviewEntry(
                    id="RPT-2001-H1",
                    at=iso(days=-4),
                    actor="Reviewer",
                    action="Moved Reported -> Under review",
                    note="Comparing REC-1002 against issuer-confirmed REC-1001.",
                )
            ],
            rightOfReply=RightOfReply(status="Requested", response=None, at=iso(days=-4)),
            appeals=[],
            reviewerApproval=False,
        ),
        FraudReportResponse(
            id="RPT-2002",
            offerId="NO-DEMO-3012",
            linkedRecordId="REC-1003",
            domain="nextorbit-verify-demo.example",
            phone="+91 90000 11122",
            paymentId="fees.verify@okdemo",
            description=rpt2_desc,
            evidenceFiles=["deposit_clause_screenshot.png"],
            entities=extract_report_entities(
                offer_id="NO-DEMO-3012",
                domain="nextorbit-verify-demo.example",
                phone="+91 90000 11122",
                payment_id="fees.verify@okdemo",
                description=rpt2_desc,
            ),
            status="Reported",
            createdAt=iso(days=-4),
            updatedAt=iso(days=-4),
            reporterRole="Candidate",
            history=[],
            rightOfReply=RightOfReply(),
            appeals=[],
            reviewerApproval=False,
        ),
        FraudReportResponse(
            id="RPT-2003",
            offerId="NT-DEMO-1001",
            linkedRecordId="REC-1005",
            domain="novatech-demo.example",
            phone="",
            paymentId="",
            description=rpt3_desc,
            evidenceFiles=[],
            entities=extract_report_entities(
                offer_id="NT-DEMO-1001",
                domain="novatech-demo.example",
                phone="",
                payment_id="",
                description=rpt3_desc,
            ),
            status="Reported",
            createdAt=iso(days=-3),
            updatedAt=iso(days=-3),
            reporterRole="Candidate",
            history=[],
            rightOfReply=RightOfReply(),
            appeals=[],
            reviewerApproval=False,
        ),
        FraudReportResponse(
            id="RPT-2004",
            offerId="CB-DEMO-4018",
            linkedRecordId="REC-1004",
            domain="cedarbridge-demo.example",
            phone="",
            paymentId="",
            description=rpt4_desc,
            evidenceFiles=[],
            entities=extract_report_entities(
                offer_id="CB-DEMO-4018",
                domain="cedarbridge-demo.example",
                phone="",
                payment_id="",
                description=rpt4_desc,
            ),
            status="Dismissed",
            createdAt=iso(days=-3, hours=-4),
            updatedAt=iso(days=-2),
            reporterRole="Candidate",
            history=[
                ReviewEntry(
                    id="RPT-2004-H1",
                    at=iso(days=-2),
                    actor="Reviewer",
                    action="Moved Under review -> Dismissed",
                    note="Incomplete metadata only; no fee demand or forgery evidence.",
                )
            ],
            rightOfReply=RightOfReply(),
            appeals=[],
            reviewerApproval=False,
        ),
    ]

    # D. Audit Timeline (10 interconnected events)
    audit = [
        AuditEventResponse(
            id="EVT-0001",
            at=iso(days=-9),
            actor="Company / HR",
            action="Offer uploaded",
            relatedRecord="REC-1000",
            description="Synthetic offer NT-DEMO-1001 (NovaTech Solutions) uploaded for Aarav Kumar.",
        ),
        AuditEventResponse(
            id="EVT-0002",
            at=iso(days=-8),
            actor="Company / HR",
            action="Issuer review finalised",
            relatedRecord="REC-1000",
            description="NovaTech Solutions HR desk confirmed all 5 fields (CTC ₹10,50,000; Low AI risk).",
        ),
        AuditEventResponse(
            id="EVT-0003",
            at=iso(days=-6),
            actor="Company / HR",
            action="Issuer field disputed",
            relatedRecord="REC-1002",
            description="BluePeak Systems disputed REC-1002 CTC (₹12,00,000 vs confirmed ₹8,00,000 on REC-1001).",
        ),
        AuditEventResponse(
            id="EVT-0004",
            at=iso(days=-5),
            actor="Candidate",
            action="Analysis completed",
            relatedRecord="REC-1003",
            description="High AI risk detected on NO-DEMO-3012 due to refundable ₹15,000 recruitment deposit clause.",
        ),
        AuditEventResponse(
            id="EVT-0005",
            at=iso(days=-4),
            actor="Candidate",
            action="Verification requested",
            relatedRecord="REC-1004",
            description="Issuer verification requested for CedarBridge Digital (CB-DEMO-4018).",
        ),
        AuditEventResponse(
            id="EVT-0006",
            at=iso(days=-3),
            actor="Candidate",
            action="Duplicate/mismatch detected",
            relatedRecord="REC-1005",
            description="REC-1005 reuses NT-DEMO-1001 from REC-1000 with differing candidate and CTC.",
        ),
        AuditEventResponse(
            id="EVT-0007",
            at=iso(days=-3),
            actor="Candidate",
            action="Consent granted",
            relatedRecord="GR-1001",
            description="Shared full compensation fields from REC-1000 with FinTrust Bank Loan Desk.",
        ),
        AuditEventResponse(
            id="EVT-0008",
            at=iso(days=-2),
            actor="Candidate",
            action="Consent granted",
            relatedRecord="GR-1002",
            description="Shared company & role only from REC-1000 with Metro Co-Working Tenant Desk.",
        ),
        AuditEventResponse(
            id="EVT-0009",
            at=iso(days=-1),
            actor="Candidate",
            action="Access revoked",
            relatedRecord="GR-1003",
            description="Revoked consent grant GR-1003 for Apex Background Checks.",
        ),
        AuditEventResponse(
            id="EVT-0010",
            at=iso(days=-4),
            actor="Reviewer",
            action="Reviewer action recorded",
            relatedRecord="RPT-2001",
            description="RPT-2001 moved to Under review with right of reply requested.",
        ),
    ]

    return offers, grants, reports, blacklist, audit


async def seed_repository(repo: OfferGuardRepository) -> dict[str, int]:
    """Idempotently seed synthetic demo records without overwriting or wiping existing data."""
    offers, grants, reports, blacklist, audit = build_synthetic_dataset()
    counts = {"offers": 0, "grants": 0, "reports": 0, "blacklist": 0, "audit": 0}

    for offer in offers:
        if await repo.get_offer(offer.id) is None:
            await repo.save_offer(offer)
            counts["offers"] += 1

    for grant in grants:
        if await repo.get_grant(grant.id) is None:
            await repo.save_grant(grant)
            counts["grants"] += 1

    for report in reports:
        if await repo.get_report(report.id) is None:
            await repo.save_report(report)
            counts["reports"] += 1

    existing_bl_ids = {b.id for b in await repo.list_blacklist()}
    for entry in blacklist:
        if entry.id not in existing_bl_ids:
            await repo.save_blacklist_entry(entry)
            counts["blacklist"] += 1

    existing_evt_ids = {e.id for e in await repo.list_audit_events()}
    for event in audit:
        if event.id not in existing_evt_ids:
            await repo.append_audit_event(event)
            counts["audit"] += 1

    return counts


async def _run_cli() -> None:
    from lib.db import db_manager
    from lib.repository import InMemoryRepository, MongoRepository

    if db_manager.db is not None:
        repo: OfferGuardRepository = MongoRepository(db_manager.db)
        await db_manager.ensure_indexes()
    else:
        repo = InMemoryRepository(seed=False)

    try:
        counts = await seed_repository(repo)
        print(f"Seeded ({repo.mode}): {counts}")
    finally:
        db_manager.close()


if __name__ == "__main__":
    asyncio.run(_run_cli())
