import { useState } from 'react';
import { Button } from './ui/Button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from './ui/Card';
import { Label } from './ui/Label';
import { Input } from './ui/Input';
import { Logo } from './Branding';
import { xhbParser } from '../services/xhbParser';
import { storageService } from '../services/storage';
import { Database, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';

export default function Onboarding({ onComplete }) {
  const [step, setStep] = useState(1);
  const [importStatus, setImportStatus] = useState('');

  const nextStep = () => setStep((s) => s + 1);

  const handleFileImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsedData = xhbParser.parse(event.target.result);
        await storageService.saveCache(parsedData);
        await storageService.saveSyncMeta({
          lastSync: new Date().toISOString(),
          fileDate: file.lastModified || null,
        });
        setImportStatus(
          `Success! Loaded ${parsedData.categories.length} categories, ${parsedData.payees.length} payees, and ${parsedData.tags.length} tags.`
        );
        setTimeout(nextStep, 1200);
      } catch (error) {
        console.error(error);
        setImportStatus('Error parsing file. Please select a valid HomeBank (.xhb) file.');
      }
    };
    reader.readAsText(file);
  };

  const handleFinish = async () => {
    await storageService.saveSettings({ hasOnboarded: true });
    onComplete();
  };

  if (step === 1) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4">
        <Card className="max-w-md w-full animate-in fade-in zoom-in duration-300 dark:bg-slate-900 dark:border-slate-800">
          <CardHeader>
            <CardTitle className="text-2xl text-center dark:text-slate-100">Welcome to HB Go</CardTitle>
            <CardDescription className="text-center text-base mt-2 dark:text-slate-400">
              Your offline, privacy-first receipt scanner for HomeBank.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex justify-center my-6">
              <div className="p-4 rounded-2xl bg-slate-900 shadow-lg">
                <Logo className="w-16 h-16" />
              </div>
            </div>
            <Button onClick={nextStep} className="w-full bg-emerald-500 hover:bg-emerald-600 text-white">
              Get Started
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4">
        <Card className="max-w-md w-full animate-in fade-in zoom-in duration-300 dark:bg-slate-900 dark:border-slate-800">
          <CardHeader>
            <CardTitle className="text-xl flex items-center gap-2 dark:text-slate-100">
              <Database className="w-6 h-6 text-brand-600 dark:text-brand-400" />
              Categories Setup
            </CardTitle>
            <CardDescription className="dark:text-slate-400">
              Standard categories are pre-loaded. If you already use HomeBank, import your .xhb file to sync categories, payees, defaults, and tags.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-3 p-4 bg-slate-50 border border-slate-100 rounded-lg dark:bg-slate-800/70 dark:border-slate-700">
              <Label className="font-semibold text-slate-700 dark:text-slate-200">
                Option 1: Import .xhb File
              </Label>
              <Input
                type="file"
                accept=".xhb"
                onChange={handleFileImport}
                className="cursor-pointer file:text-brand-600 file:font-semibold dark:text-slate-100 dark:file:text-brand-400"
              />
              <p className="flex items-start gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Parsed locally and discarded immediately after import—only categories, payees, tags,
                  and payment modes are kept. Balances and transactions are never stored.
                </span>
              </p>
              {importStatus && (
                <p
                  className={`text-sm flex items-center gap-2 ${
                    importStatus.includes('Error')
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {importStatus.includes('Error') ? (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{importStatus}</span>
                </p>
              )}
            </div>

            <div className="text-center">
              <div className="relative py-2">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-slate-200 dark:border-slate-700" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-white dark:bg-slate-900 px-2 text-slate-500 dark:text-slate-400">
                    Or
                  </span>
                </div>
              </div>

              <Button
                variant="ghost"
                onClick={nextStep}
                className="mt-2 w-full text-slate-600 dark:text-slate-300"
              >
                Use Defaults & Continue
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4">
      <Card className="max-w-md w-full animate-in fade-in zoom-in duration-300 dark:bg-slate-900 dark:border-slate-800">
        <CardHeader>
          <CardTitle className="text-2xl text-center text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-2">
            <CheckCircle2 className="w-8 h-8" />
            You're Set!
          </CardTitle>
          <CardDescription className="text-center dark:text-slate-400">
            Everything is ready. You can configure BYOK AI scanning, currency, and payment defaults anytime in Settings.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            onClick={handleFinish}
            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-lg h-12"
          >
            Start Scanning
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
