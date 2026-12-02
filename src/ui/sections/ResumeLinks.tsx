import { ChannelLink } from 'ui/common/cyber-kit/ChannelLink'
import { DisketteIcon } from 'ui/common/cyber-kit/DisketteIcon'
import {
  resumeFileHref,
  type ResumeVariant,
} from 'ui/features/experience-data/experience-data'
import { FieldLabelHeading } from './FieldLabel'

type ResumeLinkItem = { variant: ResumeVariant; label: string }

const resumeLinkRows: ResumeLinkItem[][] = [
  [{ variant: 'interactive', label: 'interactive' }],
  [
    { variant: 'gamedev', label: 'gamedev' },
    { variant: 'web', label: 'frontend' },
  ],
]

const ResumeLink = ({ variant, label }: ResumeLinkItem) => (
  <ChannelLink
    href={resumeFileHref(variant)}
    label={label}
    tone={'system'}
    trailingIcon={
      <DisketteIcon className={'my-[-0.4em] size-[1.5em] shrink-0'} />
    }
  />
)

export const ResumeLinks = ({ className }: { className?: string }) => (
  <div className={className}>
    <FieldLabelHeading muted>resume</FieldLabelHeading>
    <div
      className={`
        flex max-w-column-width flex-col gap-[8px]
        mobile-m:gap-[6px]
      `}
    >
      {resumeLinkRows.map((row) => (
        <div
          key={row[0].variant}
          className={`
            flex flex-wrap items-center gap-[8px]
            mobile-m:gap-[6px]
          `}
        >
          {row.map((item) => (
            <ResumeLink key={item.variant} {...item} />
          ))}
        </div>
      ))}
    </div>
  </div>
)
