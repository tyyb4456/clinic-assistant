import { useId, useState, type ReactNode } from 'react'
import { LANGUAGES, type ClinicSettings, type ClinicSettingsUpdate } from '../../api/admin'
import type { Language } from '../../api/patient'
import { Spinner } from '../../components/admin/PageSpinner'
import { Button, Card, ErrorNotice, OwnerOnlyNotice, PageHeader } from '../../components/admin/ui'
import { useClinicSettings, useMe, useUpdateClinicSettings } from '../../hooks/useAdmin'

const EMERGENCY_MAX = 500

/** `/admin/settings`: what patients see in handoff and emergency replies. Owner only. */
export function SettingsPage() {
  const settings = useClinicSettings()
  const me = useMe()
  const isOwner = me.data?.role === 'owner'

  return (
    <>
      <PageHeader
        title="Clinic settings"
        description="Used in the assistant's replies: the number patients are told to call, and what it says in an emergency. Also who is emailed when a patient needs a person."
      />
      {settings.isPending ? (
        <div className="flex items-center gap-3 py-10 text-sm text-gray-500">
          <Spinner /> Loading…
        </div>
      ) : settings.error ? (
        <ErrorNotice onRetry={() => settings.refetch()}>Couldn't load settings: {settings.error.message}</ErrorNotice>
      ) : (
        <div className="flex max-w-2xl flex-col gap-4">
          {me.data && !isOwner && <OwnerOnlyNotice>Only the clinic owner can change these settings.</OwnerOnlyNotice>}
          {/* Keyed so the form starts from the saved values after a clinic switch */}
          <SettingsForm key={settings.data.id} saved={settings.data} canEdit={isOwner} />
        </div>
      )}
    </>
  )
}

function SettingsForm({ saved, canEdit }: { saved: ClinicSettings; canEdit: boolean }) {
  const update = useUpdateClinicSettings()
  const [language, setLanguage] = useState<Language>(saved.default_language)
  const [contact, setContact] = useState(saved.handoff_contact ?? '')
  const [emergency, setEmergency] = useState(saved.emergency_message ?? '')
  const [alertEmail, setAlertEmail] = useState(saved.notification_email ?? '')
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const ids = { language: useId(), contact: useId(), emergency: useId(), contactHint: useId(), emergencyHint: useId(), alert: useId(), alertHint: useId() }

  const changes: ClinicSettingsUpdate = {}
  if (language !== saved.default_language) changes.default_language = language
  if (contact.trim() !== (saved.handoff_contact ?? '')) changes.handoff_contact = contact.trim()
  if (emergency.trim() !== (saved.emergency_message ?? '')) changes.emergency_message = emergency.trim()
  if (alertEmail.trim() !== (saved.notification_email ?? '')) changes.notification_email = alertEmail.trim()
  const dirty = Object.keys(changes).length > 0

  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!dirty) return
          update.mutate(changes, {
            onSuccess: (next) => {
              setContact(next.handoff_contact ?? '')
              setEmergency(next.emergency_message ?? '')
              setAlertEmail(next.notification_email ?? '')
              setSavedAt(Date.now())
            },
          })
        }}
      >
        <fieldset disabled={!canEdit || update.isPending} className="flex flex-col gap-6 p-5 sm:p-6">
          <Field label="Clinic">
            <p className="text-sm text-gray-900">
              {saved.name} <span className="text-gray-500">· chat link /c/{saved.slug}</span>
            </p>
          </Field>

          <Field label="Handoff phone number" htmlFor={ids.contact}>
            <input
              id={ids.contact}
              type="tel"
              inputMode="tel"
              autoComplete="off"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="0300-1234567"
              aria-describedby={ids.contactHint}
              maxLength={30}
              className={inputClass}
            />
            <Hint id={ids.contactHint}>
              Patients are told to call this number for medical questions and anything the documents don't cover, and get a
              call button on those replies. Leave empty for none.
            </Hint>
          </Field>

          <Field label="Staff alert email" htmlFor={ids.alert}>
            <input
              id={ids.alert}
              type="email"
              autoComplete="off"
              value={alertEmail}
              onChange={(e) => setAlertEmail(e.target.value)}
              placeholder="frontdesk@clinic.com"
              aria-describedby={ids.alertHint}
              maxLength={254}
              className={inputClass}
            />
            <Hint id={ids.alertHint}>
              Emailed when a patient asks a medical question or describes an emergency, with the question (phone and CNIC
              numbers hidden). Repeats within 10 minutes in the same chat are not sent again. Leave empty for none.
              {!saved.email_configured && (
                <strong className="mt-1 block font-semibold text-amber-800">
                  Email isn't set up on the server yet, so no alerts are sent. Ask whoever runs it to add the SMTP settings.
                </strong>
              )}
            </Hint>
          </Field>

          <Field label="Emergency message" htmlFor={ids.emergency}>
            <textarea
              id={ids.emergency}
              dir="auto"
              rows={3}
              value={emergency}
              onChange={(e) => setEmergency(e.target.value)}
              maxLength={EMERGENCY_MAX}
              placeholder="For example: The nearest emergency department is at City Hospital, Main Boulevard."
              aria-describedby={ids.emergencyHint}
              className={`${inputClass} h-auto py-2 leading-relaxed`}
            />
            <Hint id={ids.emergencyHint}>
              Added after the fixed "seek urgent care now" reply when a patient describes an emergency. Shown as written,
              in any language.{' '}
              <span className="tabular-nums">
                {emergency.length}/{EMERGENCY_MAX}
              </span>
            </Hint>
          </Field>

          <Field label="Default language" htmlFor={ids.language}>
            <select
              id={ids.language}
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              className={`${inputClass} max-w-xs bg-clay-surface`}
            >
              {LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
            <Hint>Used when a message's language can't be told. Patients are always answered in the language they write in.</Hint>
          </Field>
        </fieldset>

        {canEdit && (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-gray-100 px-5 py-4 sm:px-6">
            {update.error && <span className="mr-auto text-sm text-red-700" role="alert">{update.error.message}</span>}
            {!update.error && savedAt && !dirty && (
              <span className="mr-auto text-sm text-emerald-800" role="status">
                Saved. The next reply uses these settings.
              </span>
            )}
            <Button
              disabled={!dirty || update.isPending}
              onClick={() => {
                update.reset()
                setLanguage(saved.default_language)
                setContact(saved.handoff_contact ?? '')
                setEmergency(saved.emergency_message ?? '')
                setAlertEmail(saved.notification_email ?? '')
              }}
            >
              Discard changes
            </Button>
            <Button type="submit" variant="primary" disabled={!dirty} busy={update.isPending}>
              Save
            </Button>
          </div>
        )}
      </form>
    </Card>
  )
}

const inputClass =
  'h-9 w-full rounded-xl border border-gray-300 px-3 text-sm text-gray-900 focus:border-chat-header focus:ring-2 focus:ring-chat-header/20 focus:outline-none disabled:bg-gray-50 disabled:text-gray-600'

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-sm font-medium text-gray-800">
          {label}
        </label>
      ) : (
        <span className="text-sm font-medium text-gray-800">{label}</span>
      )}
      {children}
    </div>
  )
}

function Hint({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="text-xs leading-relaxed text-gray-500">
      {children}
    </p>
  )
}
