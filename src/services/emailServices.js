const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
    service: "gmail",

    auth: {
        user: process.env.EMAIL,
        pass: process.env.EMAIL_PASSWORD
    }
});

const HTML_ESCAPES = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
};

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);


// =====================================================
// COMMON EMAIL STYLES
// =====================================================

const getEmailTemplate = ({
    name,
    title,
    subtitle,
    otp,
    message,
    warningText,
    footerText
}) => {

    return `
<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">

    <title>${title}</title>
</head>

<body style="
    margin:0;
    padding:0;
    background-color:#f4f7fb;
    font-family:Arial, Helvetica, sans-serif;
">

    <table
        width="100%"
        cellpadding="0"
        cellspacing="0"
        border="0"
        style="background-color:#f4f7fb; padding:40px 15px;"
    >

        <tr>
            <td align="center">

                <!-- MAIN CONTAINER -->
                <table
                    width="600"
                    cellpadding="0"
                    cellspacing="0"
                    border="0"
                    style="
                        max-width:600px;
                        width:100%;
                        background:#ffffff;
                        border-radius:16px;
                        overflow:hidden;
                        box-shadow:0 8px 30px rgba(0,0,0,0.08);
                    "
                >

                    <!-- HEADER -->
                    <tr>
                        <td
                            align="center"
                            style="
                                background:linear-gradient(
                                    135deg,
                                    #2563eb,
                                    #7c3aed
                                );
                                padding:35px 20px;
                            "
                        >

                            <div style="
                                width:64px;
                                height:64px;
                                background:#ffffff;
                                border-radius:18px;
                                margin:0 auto 15px auto;
                                line-height:64px;
                                font-size:30px;
                                font-weight:bold;
                                color:#2563eb;
                            ">
                                C
                            </div>

                            <h1 style="
                                margin:0;
                                color:#ffffff;
                                font-size:28px;
                                font-weight:700;
                                letter-spacing:0.5px;
                            ">
                                ChatSee
                            </h1>

                            <p style="
                                margin:8px 0 0 0;
                                color:#e0e7ff;
                                font-size:14px;
                            ">
                                Connect. Chat. Stay Connected.
                            </p>

                        </td>
                    </tr>


                    <!-- CONTENT -->
                    <tr>
                        <td style="padding:40px 40px 30px 40px;">

                            <h2 style="
                                margin:0 0 10px 0;
                                color:#111827;
                                font-size:24px;
                            ">
                                ${title}
                            </h2>

                            <p style="
                                margin:0 0 25px 0;
                                color:#6b7280;
                                font-size:15px;
                                line-height:1.7;
                            ">
                                ${subtitle}
                            </p>


                            <!-- GREETING -->
                            <p style="
                                color:#374151;
                                font-size:15px;
                                line-height:1.7;
                            ">
                                Hello <strong>${escapeHtml(name)}</strong>,
                            </p>

                            <p style="
                                color:#4b5563;
                                font-size:15px;
                                line-height:1.7;
                            ">
                                ${message}
                            </p>


                            <!-- OTP SECTION -->
                            <div style="
                                margin:30px 0;
                                padding:25px 20px;
                                background:#f8faff;
                                border:1px solid #dbeafe;
                                border-radius:14px;
                                text-align:center;
                            ">

                                <p style="
                                    margin:0 0 12px 0;
                                    color:#6b7280;
                                    font-size:13px;
                                    text-transform:uppercase;
                                    letter-spacing:1px;
                                    font-weight:bold;
                                ">
                                    Your One-Time Password
                                </p>

                                <div style="
                                    display:inline-block;
                                    background:#ffffff;
                                    border:2px solid #2563eb;
                                    border-radius:10px;
                                    padding:14px 24px;
                                ">

                                    <span style="
                                        font-size:32px;
                                        font-weight:700;
                                        letter-spacing:8px;
                                        color:#2563eb;
                                    ">
                                        ${otp}
                                    </span>

                                </div>

                                <p style="
                                    margin:15px 0 0 0;
                                    color:#6b7280;
                                    font-size:13px;
                                ">
                                    This code will expire in <strong>10 minutes</strong>.
                                </p>

                            </div>


                            <!-- WARNING -->
                            <div style="
                                background:#fff7ed;
                                border-left:4px solid #f97316;
                                padding:15px 18px;
                                border-radius:8px;
                                margin:25px 0;
                            ">

                                <p style="
                                    margin:0;
                                    color:#9a3412;
                                    font-size:13px;
                                    line-height:1.6;
                                ">
                                    <strong>Security Notice:</strong><br>
                                    ${warningText}
                                </p>

                            </div>


                            <p style="
                                margin-top:30px;
                                color:#6b7280;
                                font-size:14px;
                                line-height:1.7;
                            ">
                                If you didn't request this code, you can safely ignore
                                this email. Your account remains secure.
                            </p>

                        </td>
                    </tr>


                    <!-- FOOTER -->
                    <tr>
                        <td
                            align="center"
                            style="
                                background:#f9fafb;
                                border-top:1px solid #eef2f7;
                                padding:25px 20px;
                            "
                        >

                            <p style="
                                margin:0 0 8px 0;
                                color:#374151;
                                font-size:14px;
                                font-weight:bold;
                            ">
                                ${footerText}
                            </p>

                            <p style="
                                margin:0;
                                color:#9ca3af;
                                font-size:12px;
                                line-height:1.6;
                            ">
                                This is an automated email from ChatSee.
                                Please do not reply to this email.
                            </p>

                            <p style="
                                margin:12px 0 0 0;
                                color:#9ca3af;
                                font-size:11px;
                            ">
                                © ${new Date().getFullYear()} ChatSee. All rights reserved.
                            </p>

                        </td>
                    </tr>

                </table>

            </td>
        </tr>

    </table>

</body>
</html>
`;
};


// =====================================================
// EMAIL VERIFICATION OTP
// =====================================================

const sendOTPEmail = async (email, name, otp) => {

    try {

        const html = getEmailTemplate({

            name,

            title: "Verify Your Email",

            subtitle:
                "One last step to activate your ChatSee account.",

            message:
                "Thank you for joining ChatSee! To complete your registration and verify that this email address belongs to you, please enter the verification code below in the app.",

            otp,

            warningText:
                "Never share this verification code with anyone. ChatSee support will never ask you for your OTP.",

            footerText:
                "Welcome to ChatSee!"
        });


        await transporter.sendMail({

            from: `"ChatSee" <${process.env.EMAIL}>`,

            to: email,

            subject: "🔐 Verify your ChatSee account",

            html

        });


        console.log("✅ OTP Email Sent Successfully.");

    } catch (error) {

        console.error("❌ Email Sending Failed");
        console.error(error.message);

        throw error;
    }
};


// =====================================================
// PASSWORD RESET OTP
// =====================================================

const sendPasswordResetOTPEmail = async (email, name, otp) => {

    try {

        const html = getEmailTemplate({

            name,

            title: "Reset Your Password",

            subtitle:
                "We received a request to reset your ChatSee password.",

            message:
                "Use the one-time password below to verify your identity and continue with resetting your password.",

            otp,

            warningText:
                "If you did not request a password reset, do not share this code with anyone. We recommend changing your password if you believe your account may be compromised.",

            footerText:
                "Your security matters to us."
        });


        await transporter.sendMail({

            from: `"ChatSee" <${process.env.EMAIL}>`,

            to: email,

            subject: "🔑 ChatSee password reset code",

            html

        });


        console.log(
            "✅ Password Reset OTP Email Sent Successfully."
        );

    } catch (error) {

        console.error("❌ Email Sending Failed");
        console.error(error.message);

        throw error;
    }
};


// =====================================================
// EXPORT
// =====================================================

module.exports = {
    sendOTPEmail,
    sendPasswordResetOTPEmail
};