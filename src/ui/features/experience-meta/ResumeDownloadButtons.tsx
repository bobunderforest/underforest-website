import { Button } from 'ui/controls/Button'
import { DisketteIcon } from 'ui/common/cyber-kit/DisketteIcon'
import {
  RESUME_VARIANTS,
  resumeFileHref,
  type ResumeVariant,
} from 'ui/features/experience-data/experience-data'
import { cns } from 'utils/formatters/classnames'

export const RESUME_DOWNLOADS: { variant: ResumeVariant; label: string }[] = [
  { variant: 'interactive', label: 'Resume_Interactive.PDF' },
  { variant: 'web', label: 'Resume_Frontend.PDF' },
  { variant: 'gamedev', label: 'Resume_Gamedev.PDF' },
]

export const ResumeDownloadButtons = ({
  className,
}: {
  className?: string
}) => (
  <div
    className={cns(
      `
        grid grid-cols-2 gap-3
        tablet-s:grid-cols-1
      `,
      className,
    )}
  >
    {RESUME_DOWNLOADS.map(({ variant, label }) => (
      <div
        key={variant}
        className={`
          first:col-span-2
          tablet-s:first:col-span-1
        `}
      >
        <Button
          dither
          wide
          icon={<DisketteIcon className={'size-[25px]'} />}
          href={resumeFileHref(variant)}
          isExternal
          accent={'neutral'}
          aria-label={`Open ${RESUME_VARIANTS[variant].title} resume PDF`}
        >
          {label}
        </Button>
      </div>
    ))}
  </div>
)
