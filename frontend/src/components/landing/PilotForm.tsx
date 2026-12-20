import { AnimatePresence, m, useReducedMotion } from 'framer-motion'
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { submitPilotRequest, type DoctorCount, type PilotRequest } from '../../lib/pilot'
import { ClayButton } from './ClayButton'
import { CheckIcon } from './icons'
import { SECTION } from './site'

const COPY = {
  title: 'Book your free pilot',
  intro: "Tell us about your clinic. We'll set up the assistant with your documents.",
  fields: {
    clinicName: 'Clinic name',
    name: 'Your name',
    contact: 'Email or WhatsApp number',
    doctors: 'Number of doctors',
    message: 'Message',
  },
  optional: 'optional',
  doctorsPlaceholder: 'Choose',
  doctorOptions: ['1', '2-5', '6+'] as DoctorCount[],
  contactHint: 'For example name@clinic.com or +92 300 1234567',
  submit: 'Book a free pilot',
  sending: 'Sending...',
  success: "Thanks! We'll contact you within 24 hours.",
  error: "Your request didn't go through. Check your connection and try again.",
  retry: 'Try again',
  errors: {
    clinicName: "Enter your clinic's name.",
    name: 'Enter your name.',
    contact: 'Enter an email address or a WhatsApp number with at least 10 digits.',
    doctors: 'Choose how many doctors work at your clinic.',
    message: 'Keep the message under 1,000 characters.',
  },
}

type Field = keyof typeof COPY.fields
type Values = Record<Field, string>
type Errors = Partial<Record<Field, string>>

const EMPTY: Values = { clinicName: '', name: '', contact: '', doctors: '', message: '' }
const ORDER: Field[] = ['clinicName', 'name', 'contact', 'doctors', 'message']

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE = /^\+?\d{10,15}$/ // after removing spaces, dashes, dots and brackets

function validate(values: Values): Errors {
  const errors: Errors = {}
  if (values.clinicName.trim().length < 2) errors.clinicName = COPY.errors.clinicName
  if (values.name.trim().length < 2) errors.name = COPY.errors.name
  const contact = values.contact.trim()
  if (!EMAIL.test(contact) && !PHONE.test(contact.replace(/[\s\-.()]/g, ''))) errors.contact = COPY.errors.contact
  if (!COPY.doctorOptions.includes(values.doctors as DoctorCount)) errors.doctors = COPY.errors.doctors
  if (values.message.length > 1000) errors.message = COPY.errors.message
  return errors
}

type Status = 'idle' | 'sending' | 'success' | 'error'

export function PilotForm() {
  const [values, setValues] = useState<Values>(EMPTY)
  const [errors, setErrors] = useState<Errors>({})
  const [submitted, setSubmitted] = useState(false) // validate as you type only after the first attempt
  const [status, setStatus] = useState<Status>('idle')
  const honeypot = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const reduce = useReducedMotion()

  function update(field: Field, value: string) {
    const next = { ...values, [field]: value }
    setValues(next)
    if (submitted) setErrors(validate(next))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (status === 'sending') return
    setSubmitted(true)
    const found = validate(values)
    setErrors(found)
    const first = ORDER.find((field) => found[field])
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }

    // A bot filled the hidden field: act as if it worked, send nothing
    if (honeypot.current?.value) {
      setStatus('success')
      return
    }

    setStatus('sending')
    const request: PilotRequest = {
      clinicName: values.clinicName.trim(),
      name: values.name.trim(),
      contact: values.contact.trim(),
      doctors: values.doctors as DoctorCount,
      message: values.message.trim() || undefined,
    }
    try {
      await submitPilotRequest(request)
      setStatus('success')
    } catch {
      setStatus('error')
    }
  }

  return (
    <div id={SECTION.pilotForm} className="scroll-mt-28">
      {/* Polite live region: the success card is announced when it replaces the form */}
      <div aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          {status === 'success' ? (
            <m.div
              key="success"
              initial={reduce ? false : { opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: 'spring', duration: 0.5, bounce: 0.3 }}
              className="flex flex-col items-center gap-4 rounded-[32px] bg-clay-cream px-6 py-12 text-center shadow-clay-lg"
            >
              <span className="grid size-16 place-items-center rounded-full bg-clay-mint text-clay-deep shadow-clay" aria-hidden="true">
                <CheckIcon className="size-8" />
              </span>
              <p className="max-w-sm text-xl font-extrabold tracking-[-0.01em] text-clay-ink">{COPY.success}</p>
            </m.div>
          ) : (
            <m.form
              key="form"
              ref={formRef}
              noValidate
              onSubmit={onSubmit}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              aria-labelledby="pilot-form-title"
              className="relative rounded-[32px] bg-clay-cream p-6 shadow-clay-lg sm:p-9"
            >
              <h3 id="pilot-form-title" className="text-2xl font-extrabold tracking-[-0.02em] text-clay-ink">
                {COPY.title}
              </h3>
              <p className="mt-2 text-clay-muted">{COPY.intro}</p>

              <div className="mt-7 grid gap-5 sm:grid-cols-2">
                <TextField field="clinicName" autoComplete="organization" values={values} errors={errors} onChange={update} />
                <TextField field="name" autoComplete="name" values={values} errors={errors} onChange={update} />
                <TextField
                  field="contact"
                  autoComplete="email"
                  hint={COPY.contactHint}
                  values={values}
                  errors={errors}
                  onChange={update}
                />
                <FieldShell field="doctors" errors={errors}>
                  {(props) => (
                    <select
                      {...props}
                      value={values.doctors}
                      onChange={(event) => update('doctors', event.target.value)}
                      className={`${INPUT} appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2024%2024'%20fill='none'%20stroke='%2317332f'%20stroke-width='2'%3E%3Cpath%20d='m6%209%206%206%206-6'/%3E%3C/svg%3E")] bg-[length:20px] bg-[right_14px_center] bg-no-repeat pr-11`}
                    >
                      <option value="" disabled>
                        {COPY.doctorsPlaceholder}
                      </option>
                      {COPY.doctorOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  )}
                </FieldShell>
                <div className="sm:col-span-2">
                  <FieldShell field="message" errors={errors} optional>
                    {(props) => (
                      <textarea
                        {...props}
                        rows={4}
                        value={values.message}
                        onChange={(event) => update('message', event.target.value)}
                        className={`${INPUT} min-h-28 resize-y py-3`}
                      />
                    )}
                  </FieldShell>
                </div>
              </div>

              {/* Honeypot: hidden from people and screen readers, filled in only by bots */}
              <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
                <label>
                  Website
                  <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" />
                </label>
              </div>

              {status === 'error' && (
                <p role="alert" className="mt-6 rounded-2xl bg-clay-peach/70 px-4 py-3 font-bold text-[#6e2f14]">
                  {COPY.error}
                </p>
              )}

              <div className="mt-7">
                <ClayButton type="submit" disabled={status === 'sending'} fullOnMobile>
                  {status === 'sending' ? COPY.sending : status === 'error' ? COPY.retry : COPY.submit}
                </ClayButton>
              </div>
            </m.form>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

const INPUT =
  'block min-h-12 w-full rounded-2xl border border-transparent bg-white px-4 text-base text-clay-ink shadow-[inset_0_2px_5px_rgb(23_51_47/0.08)] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-clay-muted/70 focus-visible:border-clay-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay-deep aria-[invalid=true]:border-[#b4441f]'

interface ControlProps {
  id: string
  name: Field
  'aria-invalid': boolean
  'aria-describedby'?: string
  required?: boolean
}

/** Label, the control, then an optional hint and the inline error, wired up for screen readers. */
function FieldShell({
  field,
  errors,
  hint,
  optional = false,
  children,
}: {
  field: Field
  errors: Errors
  hint?: string
  optional?: boolean
  children: (props: ControlProps) => ReactNode
}) {
  const id = `pilot-${field}-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const error = errors[field]
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold text-clay-ink">
        {COPY.fields[field]}
        {optional && <span className="font-normal text-clay-muted"> ({COPY.optional})</span>}
      </label>
      {children({ id, name: field, 'aria-invalid': Boolean(error), 'aria-describedby': describedBy, required: !optional })}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-clay-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-bold text-[#a23a17]">
          {error}
        </p>
      )}
    </div>
  )
}

function TextField({
  field,
  values,
  errors,
  onChange,
  autoComplete,
  hint,
}: {
  field: Field
  values: Values
  errors: Errors
  onChange: (field: Field, value: string) => void
  autoComplete: string
  hint?: string
}) {
  return (
    <FieldShell field={field} errors={errors} hint={hint}>
      {(props) => (
        <input
          {...props}
          type="text"
          autoComplete={autoComplete}
          value={values[field]}
          onChange={(event) => onChange(field, event.target.value)}
          className={INPUT}
        />
      )}
    </FieldShell>
  )
}
