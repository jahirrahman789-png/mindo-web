import React, { useState, useEffect } from 'react';
import {
  Mail,
  Shield,
  Key,
  Server,
  Send,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  X,
  HelpCircle
} from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { Input } from './Input';
import { verificationService } from '../../services';

interface EmailConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfigSaved?: () => void;
  defaultRecipientEmail?: string;
}

export const EmailConfigModal: React.FC<EmailConfigModalProps> = ({
  isOpen,
  onClose,
  onConfigSaved,
  defaultRecipientEmail = 'jahirrahman789@gmail.com',
}) => {
  const [provider, setProvider] = useState<'gmail' | 'brevo' | 'smtp2go' | 'resend' | 'custom'>('gmail');
  const [host, setHost] = useState('smtp.gmail.com');
  const [port, setPort] = useState(465);
  const [secure, setSecure] = useState(true);
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [fromName, setFromName] = useState('MINDO Sanctuary');
  const [fromEmail, setFromEmail] = useState('');
  const [hasExistingPassword, setHasExistingPassword] = useState(false);
  const [isConfigured, setIsConfigured] = useState(false);

  // Testing State
  const [testEmail, setTestEmail] = useState(defaultRecipientEmail);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Saving State
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadConfig();
    }
  }, [isOpen]);

  const loadConfig = async () => {
    try {
      const cfg = await verificationService.getEmailConfig();
      if (cfg) {
        setProvider((cfg.provider as 'gmail' | 'brevo' | 'smtp2go' | 'resend' | 'custom') || 'gmail');
        setHost(cfg.host || 'smtp.gmail.com');
        setPort(cfg.port || 465);
        setUser(cfg.user || '');
        setFromEmail(cfg.fromEmail || '');
        setHasExistingPassword(cfg.hasPassword);
        setIsConfigured(cfg.isConfigured);
      }
    } catch {
      // fallback
    }
  };

  const handleProviderChange = (p: 'gmail' | 'brevo' | 'smtp2go' | 'resend' | 'custom') => {
    setProvider(p);
    setSaveError(null);
    setSaveSuccess(null);
    setTestResult(null);

    if (p === 'gmail') {
      setHost('smtp.gmail.com');
      setPort(465);
      setSecure(true);
      if (!fromEmail && user) setFromEmail(user);
    } else if (p === 'brevo') {
      setHost('smtp-relay.brevo.com');
      setPort(587);
      setSecure(false);
    } else if (p === 'smtp2go') {
      setHost('mail.smtp2go.com');
      setPort(2525);
      setSecure(false);
    } else if (p === 'resend') {
      setHost('smtp.resend.com');
      setPort(465);
      setSecure(true);
      setUser('resend');
    }
  };

  const handleSaveAndVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);
    setTestResult(null);

    if (!user.trim()) {
      setSaveError('Username / Email is required.');
      return;
    }

    if (!pass.trim() && !hasExistingPassword) {
      setSaveError('Password / App Password / API Key is required.');
      return;
    }

    setIsSaving(true);
    try {
      const res = await verificationService.updateEmailConfig({
        provider,
        host,
        port: Number(port),
        secure,
        user: user.trim(),
        pass: pass.trim(),
        fromName: fromName.trim() || 'MINDO Sanctuary',
        fromEmail: fromEmail.trim() || user.trim(),
      });

      setSaveSuccess(res.message || 'Email delivery settings verified and saved!');
      setIsConfigured(true);
      setHasExistingPassword(true);
      if (onConfigSaved) onConfigSaved();
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save configuration');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendTestEmail = async () => {
    setTestResult(null);
    setSaveError(null);
    if (!testEmail.trim()) {
      setTestResult({ success: false, message: 'Please enter a test email address' });
      return;
    }

    setIsTesting(true);
    try {
      const res = await verificationService.sendTestEmail(testEmail.trim());
      setTestResult({
        success: true,
        message: `Real test email successfully delivered to ${testEmail}! (MessageId: ${res.messageId})`,
      });
    } catch (err: unknown) {
      setTestResult({
        success: false,
        message: err instanceof Error ? err.message : 'Test email failed to send',
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Email Delivery Settings (SMTP Configuration)" maxWidth="max-w-2xl">
      <div className="flex flex-col gap-5 p-2 sm:p-4 text-slate-100 max-h-[80vh] overflow-y-auto">
        {/* Header Explainer */}
        <div className="p-4 rounded-xl bg-cyan-950/30 border border-cyan-500/30 text-xs text-slate-300 space-y-2">
          <div className="flex items-center gap-2 text-cyan-400 font-semibold text-sm">
            <Mail className="w-4 h-4 text-cyan-400" />
            <span>Real SMTP Email OTP Delivery (100% Free Tiers)</span>
          </div>
          <p>
            Connect any free-tier email provider to deliver 6-digit verification OTPs directly into users' inboxes (including spam/promotions bypass). Zero paid subscriptions or credit cards required.
          </p>
          <div className="flex items-center gap-2 text-[11px] text-cyan-300">
            <Shield className="w-3.5 h-3.5" />
            <span>Status: {isConfigured ? '✓ Configured & Active' : '⚠ Waiting for Credentials'}</span>
          </div>
        </div>

        {/* Provider Selector Tabs */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-semibold text-slate-300">Select Free Email Provider:</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => handleProviderChange('gmail')}
              className={`p-3 rounded-xl border text-left flex flex-col gap-1 transition-all ${
                provider === 'gmail'
                  ? 'bg-cyan-950/50 border-cyan-400 text-white shadow-md'
                  : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="text-xs font-bold text-cyan-300">Gmail SMTP</span>
              <span className="text-[10px] text-slate-400">Free 500 emails/day</span>
            </button>

            <button
              type="button"
              onClick={() => handleProviderChange('brevo')}
              className={`p-3 rounded-xl border text-left flex flex-col gap-1 transition-all ${
                provider === 'brevo'
                  ? 'bg-cyan-950/50 border-cyan-400 text-white shadow-md'
                  : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="text-xs font-bold text-teal-300">Brevo Free</span>
              <span className="text-[10px] text-slate-400">Free 300 emails/day</span>
            </button>

            <button
              type="button"
              onClick={() => handleProviderChange('smtp2go')}
              className={`p-3 rounded-xl border text-left flex flex-col gap-1 transition-all ${
                provider === 'smtp2go'
                  ? 'bg-cyan-950/50 border-cyan-400 text-white shadow-md'
                  : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="text-xs font-bold text-sky-300">SMTP2GO</span>
              <span className="text-[10px] text-slate-400">Free 1,000/month</span>
            </button>

            <button
              type="button"
              onClick={() => handleProviderChange('custom')}
              className={`p-3 rounded-xl border text-left flex flex-col gap-1 transition-all ${
                provider === 'custom'
                  ? 'bg-cyan-950/50 border-cyan-400 text-white shadow-md'
                  : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="text-xs font-bold text-slate-200">Custom SMTP</span>
              <span className="text-[10px] text-slate-400">Any Free Host</span>
            </button>
          </div>
        </div>

        {/* Provider Setup Guide Hint */}
        {provider === 'gmail' && (
          <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-[11px] text-slate-300 space-y-1">
            <div className="font-semibold text-cyan-300 flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5" />
              <span>How to get your Free Gmail App Password:</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-slate-400 pl-1">
              <li>Open your Google Account at <strong>myaccount.google.com/security</strong></li>
              <li>Ensure <strong>2-Step Verification</strong> is ON</li>
              <li>Search for <strong>"App passwords"</strong>, name it "MINDO", and click Create</li>
              <li>Paste the 16-character code below as Password (e.g. <code>abcd efgh ijkl mnop</code>)</li>
            </ol>
          </div>
        )}

        {/* Configuration Form */}
        <form onSubmit={handleSaveAndVerify} className="flex flex-col gap-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="SMTP Host"
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder="smtp.gmail.com"
              leftIcon={<Server className="w-4 h-4 text-cyan-400" />}
              required
            />

            <Input
              label="SMTP Port"
              type="number"
              value={port}
              onChange={(e) => setPort(Number(e.target.value))}
              placeholder="465"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={provider === 'gmail' ? 'Your Gmail Address' : 'SMTP Username / Email'}
              type="text"
              value={user}
              onChange={(e) => setUser(e.target.value)}
              placeholder="you@gmail.com"
              leftIcon={<Mail className="w-4 h-4 text-cyan-400" />}
              required
            />

            <Input
              label={
                provider === 'gmail'
                  ? 'Gmail 16-Char App Password'
                  : 'SMTP Password / API Key'
              }
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              placeholder={hasExistingPassword ? '•••••••••••••••• (Leave blank to keep)' : 'Enter password'}
              leftIcon={<Key className="w-4 h-4 text-cyan-400" />}
              required={!hasExistingPassword}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Sender Name"
              type="text"
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              placeholder="MINDO Sanctuary"
            />

            <Input
              label="From Email (Sender Address)"
              type="email"
              value={fromEmail}
              onChange={(e) => setFromEmail(e.target.value)}
              placeholder={user || 'noreply@mindo.app'}
            />
          </div>

          {saveError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{saveError}</span>
            </div>
          )}

          {saveSuccess && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{saveSuccess}</span>
            </div>
          )}

          <div className="flex items-center gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isSaving}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
              className="flex-1 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500"
            >
              Save & Verify SMTP
            </Button>
          </div>
        </form>

        {/* Test Email Section */}
        <div className="border-t border-slate-800 pt-4 flex flex-col gap-3">
          <h4 className="text-xs font-bold text-slate-200 flex items-center gap-2">
            <Send className="w-3.5 h-3.5 text-cyan-400" />
            <span>Test Real Email Delivery to Inbox</span>
          </h4>
          <p className="text-[11px] text-slate-400">
            Send a real test email to verify that incoming emails arrive in your personal inbox:
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-2">
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="e.g. jahirrahman789@gmail.com"
              className="w-full flex-1 h-10 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white outline-none focus:border-cyan-500"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleSendTestEmail}
              isLoading={isTesting}
              leftIcon={<Send className="w-3.5 h-3.5" />}
              className="w-full sm:w-auto h-10 shrink-0"
            >
              Send Test Email
            </Button>
          </div>

          {testResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                testResult.success
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
