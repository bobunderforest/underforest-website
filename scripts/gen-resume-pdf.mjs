import { createWriteStream } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import PDFDocument from 'pdfkit'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outputDir = join(root, 'public', 'resume')

const readJson = async (relativePath) =>
  JSON.parse(await readFile(join(root, relativePath), 'utf8'))

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

const formatMonth = (value) => {
  const [year, month] = String(value).split('-')
  if (!month) return year
  return `${MONTHS[Number(month) - 1]} ${year}`
}

const formatPeriod = (from, to) =>
  formatMonth(from) === formatMonth(to)
    ? formatMonth(from)
    : `${formatMonth(from)} — ${formatMonth(to)}`

const durationLabel = (from, to) => {
  const [fy, fm] = String(from).split('-').map(Number)
  const [ty, tm] = String(to).split('-').map(Number)
  if (!fm || !tm) return ''
  const months = (ty - fy) * 12 + (tm - fm) + 1
  if (months <= 1) return ''
  if (months < 12) return `${months} mo`
  const years = Math.floor(months / 12)
  const rest = months % 12
  return rest ? `${years} yr ${rest} mo` : `${years} yr`
}

const periodYear = (value) => String(value ?? '').match(/\d{4}/)?.[0] ?? ''

const matchesVariantDomains = (domains, variant) =>
  variant.domains.some((domain) => (domains ?? []).includes(domain))

const selectVariantSkills = (skills, variant) =>
  variant.skills
    ? skills.filter((skill) => variant.skills.includes(skill.label))
    : skills.filter((skill) => matchesVariantDomains(skill.domains, variant))

const SKILL_AREAS = [
  'Engine & gameplay',
  'Graphics & real-time',
  'Web & frontend',
  'Backend & data',
  'Web3',
  'Tooling',
]

const groupSkills = (skills, variant) => {
  const selected = selectVariantSkills(skills, variant)
  const areas = [
    ...new Set([
      ...SKILL_AREAS,
      ...selected.map((skill) => skill.area).filter(Boolean),
    ]),
  ]
  return areas
    .map((area) => ({
      title: area,
      items: selected.filter((skill) => skill.area === area),
    }))
    .filter((group) => group.items.length)
}

const entryHeadline = (entry) => {
  if (entry.break) return 'Career break'
  if (entry.aside) return entry.asideLabel
  return [entry.role, entry.place].filter(Boolean).join(' — ')
}

const entryMeta = (entry) => {
  const period = entry.periodLabel ?? formatPeriod(entry.from, entry.to)
  const duration = entry.periodLabel ? '' : durationLabel(entry.from, entry.to)
  return [entry.employment, duration ? `${period} (${duration})` : period]
    .filter(Boolean)
    .join(' · ')
}

const SIZE = {
  name: 21,
  title: 11,
  section: 10,
  entry: 11,
  body: 9.5,
  stack: 9.5,
}

const COLOR = {
  text: '#111111',
  muted: '#4a4a4a',
  faint: '#7a7a7a',
  accent: '#a77a2e',
  tint: '#f8f1e2',
  linkUnderline: '#e3d2b0',
  pillLinkUnderline: '#d4b880',
}

const HEADING_TINT_PAD_Y = 6
const HEADING_SPACE_BEFORE = 16
const HEADING_SPACE_AFTER = 12
const HEADING_MIN_CONTENT = SIZE.body * 3

const FONT = {
  regular: 'Inter',
  bold: 'Inter-Bold',
  italic: 'Inter-Italic',
}

const interFile = (variant) =>
  join(
    root,
    'node_modules',
    '@fontsource',
    'inter',
    'files',
    `inter-latin-${variant}.woff`,
  )

const registerFonts = (doc) => {
  doc.registerFont(FONT.regular, interFile('400-normal'))
  doc.registerFont(FONT.bold, interFile('700-normal'))
  doc.registerFont(FONT.italic, interFile('400-italic'))
}

const PAGE_MARGIN = 52
const STACK_SPACE_BEFORE = 0
const PROSE_LINE_GAP = 3
const BULLET_SPACE_AFTER = 2
const LINK_SEPARATOR = '  ·  '
const PILL_PAD_X = 5
const PILL_PAD_Y = 5
const PILL_UNDERLINE_OFFSET = 1.5
const PILL_RADIUS = 3
const PILL_GAP_BEFORE = 1
const LINKS_LABEL = 'Links: '
const STACK_LABEL = 'Stack: '
const ENTRY_SPACE_BEFORE = 10
const UNBREAKABLE_ENTRY_MAX_BULLETS = 4
const BROKEN_ENTRY_LEADING_BULLETS = 2

const stackItemsText = (skills) => skills.join(' · ')

const stripProtocol = (url) => url.replace(/^https?:\/\/(www\.)?/, '')
const linkDomain = (url) => stripProtocol(url).replace(/\/$/, '').split('/')[0]

const resolveLinks = (item, hrefLabel) => {
  const seen = new Set()
  const out = []
  const add = (label, href) => {
    if (!href || seen.has(href)) return
    seen.add(href)
    out.push({ label, href })
  }
  if (item.href) add(hrefLabel ?? linkDomain(item.href), item.href)
  for (const link of item.links ?? []) add(link.label, link.href)
  return out
}

const buildDocument = ({ variant, data, socials, doc }) => {
  const contentWidth =
    doc.page.width - doc.page.margins.left - doc.page.margins.right

  const paragraph = (text, options = {}) => {
    doc
      .font(options.bold ? FONT.bold : FONT.regular)
      .fontSize(options.size ?? SIZE.body)
      .fillColor(options.color ?? COLOR.text)
      .text(text, { width: contentWidth, lineGap: 1.5, ...options })
  }

  const sectionHeading = (text, firstContentHeight = HEADING_MIN_CONTENT) => {
    const bandHeight = SIZE.section + HEADING_TINT_PAD_Y * 2
    keepTogether(
      HEADING_SPACE_BEFORE +
        bandHeight +
        HEADING_SPACE_AFTER +
        firstContentHeight,
    )
    const bandTop = doc.y + HEADING_SPACE_BEFORE
    doc.rect(0, bandTop, doc.page.width, bandHeight).fill(COLOR.tint)
    doc.font(FONT.bold).fontSize(SIZE.section)
    const capHeight = (doc._font.capHeight / 1000) * SIZE.section
    const ascent = (doc._font.ascender / 1000) * SIZE.section
    const baselineY = bandTop + (bandHeight + capHeight) / 2
    doc.y = baselineY - ascent
    paragraph(text.toUpperCase(), {
      bold: true,
      size: SIZE.section,
      color: COLOR.accent,
      characterSpacing: 1.4,
      lineGap: 0,
    })
    doc.y = bandTop + bandHeight + HEADING_SPACE_AFTER
  }

  const bullets = (lines) => {
    lines.forEach((line) => {
      doc.font(FONT.regular).fontSize(SIZE.body).fillColor(COLOR.accent)
      doc.text('•  ', {
        width: contentWidth,
        lineGap: PROSE_LINE_GAP,
        indent: 6,
        continued: true,
      })
      doc.fillColor(COLOR.text).text(line)
      doc.y += BULLET_SPACE_AFTER
    })
  }

  const stackLine = (skills) => {
    doc.y += STACK_SPACE_BEFORE
    doc
      .font(FONT.regular)
      .fontSize(SIZE.stack)
      .fillColor(COLOR.muted)
      .text(STACK_LABEL, { width: contentWidth, lineGap: 1.5, continued: true })
    doc.fillColor(COLOR.faint).text(stackItemsText(skills))
  }

  const measureText = (text, options = {}) => {
    doc
      .font(options.bold ? FONT.bold : FONT.regular)
      .fontSize(options.size ?? SIZE.body)
    return doc.heightOfString(text, {
      width: contentWidth,
      lineGap: 1.5,
      ...options,
    })
  }

  const keepTogether = (height) => {
    const bottom = doc.page.height - doc.page.margins.bottom
    const atPageTop = doc.y <= doc.page.margins.top + 1
    if (!atPageTop && doc.y + height > bottom) doc.addPage()
  }

  const underlineLinks = ({ items, startX, lineTop }) => {
    let x = startX
    const underlineY = lineTop + doc.currentLineHeight() - 0.5
    doc.save().lineWidth(0.5).strokeColor(COLOR.linkUnderline)
    items.forEach((item) => {
      const width = doc.widthOfString(item.label)
      if (item.href)
        doc
          .moveTo(x, underlineY)
          .lineTo(x + width, underlineY)
          .stroke()
      x += width + doc.widthOfString(LINK_SEPARATOR)
    })
    doc.restore()
  }

  const linkRow = ({ items, label = '', emphasizedLabel = false }) => {
    if (!items.length) return
    const lineTop = doc.y
    const labelFont = emphasizedLabel ? FONT.bold : FONT.regular
    doc.font(labelFont).fontSize(SIZE.body)
    const labelWidth = doc.widthOfString(label)
    if (label)
      doc
        .fillColor(emphasizedLabel ? COLOR.text : COLOR.muted)
        .text(label, { width: contentWidth, lineGap: 1.5, continued: true })
    doc.font(FONT.regular)
    const linksText = items.map((item) => item.label).join(LINK_SEPARATOR)
    const fitsOneLine =
      labelWidth + doc.widthOfString(linksText) <= contentWidth
    items.forEach((item, index) => {
      const isLast = index === items.length - 1
      doc.fillColor(COLOR.accent).text(item.label, {
        width: contentWidth,
        lineGap: 1.5,
        continued: !isLast,
        link: item.href ?? null,
      })
      if (!isLast)
        doc
          .fillColor(COLOR.muted)
          .text(LINK_SEPARATOR, { continued: true, link: null })
    })
    if (fitsOneLine)
      underlineLinks({
        items,
        startX: doc.page.margins.left + labelWidth,
        lineTop,
      })
  }

  const portfolioLine = (site) => {
    const label = 'Portfolio: '
    const linkLabel = stripProtocol(site)
    const lineTop = doc.y
    doc.font(FONT.bold).fontSize(SIZE.body)
    const linkLeft =
      doc.page.margins.left + doc.widthOfString(label) + PILL_GAP_BEFORE
    doc.font(FONT.regular)
    const pillLeft = doc.page.margins.left - PILL_PAD_X
    const pillWidth =
      linkLeft + doc.widthOfString(linkLabel) + PILL_PAD_X - pillLeft
    const baselineY = lineTop + (doc._font.ascender / 1000) * SIZE.body
    const capHeight = (doc._font.capHeight / 1000) * SIZE.body
    const pillHeight = capHeight + PILL_PAD_Y * 2
    const linkWidth = doc.widthOfString(linkLabel)
    doc
      .roundedRect(
        pillLeft,
        baselineY - capHeight - PILL_PAD_Y,
        pillWidth,
        pillHeight,
        PILL_RADIUS,
      )
      .fill(COLOR.tint)
    doc
      .save()
      .lineWidth(0.5)
      .strokeColor(COLOR.pillLinkUnderline)
      .moveTo(linkLeft, baselineY + PILL_UNDERLINE_OFFSET)
      .lineTo(linkLeft + linkWidth, baselineY + PILL_UNDERLINE_OFFSET)
      .stroke()
      .restore()
    doc
      .font(FONT.bold)
      .fillColor(COLOR.text)
      .text(label, doc.page.margins.left, lineTop, { lineBreak: false })
    doc
      .font(FONT.regular)
      .fillColor(COLOR.accent)
      .text(linkLabel, linkLeft, lineTop, {
        link: site,
        lineBreak: false,
      })
    doc.x = doc.page.margins.left
    doc.y = lineTop + doc.currentLineHeight(true) + 1.5
  }

  const entryLinksText = (entry) =>
    LINKS_LABEL +
    resolveLinks(entry)
      .map((link) => link.label)
      .join(LINK_SEPARATOR)

  const entryLinksLine = (entry) =>
    linkRow({ items: resolveLinks(entry), label: LINKS_LABEL })

  const entryBullets = (entry) => entry.resume?.summary ?? entry.summary ?? []

  const bulletsKeptWithHeading = (entry) => {
    const summary = entryBullets(entry)
    return summary.length <= UNBREAKABLE_ENTRY_MAX_BULLETS
      ? summary
      : summary.slice(0, BROKEN_ENTRY_LEADING_BULLETS)
  }

  const measureEntryHead = (entry) => {
    const summary = bulletsKeptWithHeading(entry)
    const skills = entry.resume?.skills ?? entry.skills
    const links = resolveLinks(entry)
    let height = measureText(entryHeadline(entry), {
      bold: true,
      size: SIZE.entry,
    })
    height += measureText(entryMeta(entry))
    if (resolveLinks(entry).length) height += measureText(entryLinksText(entry))
    height += SIZE.body * 0.4
    summary.forEach((line) => {
      height +=
        measureText(`•  ${line}`, { indent: 6, lineGap: PROSE_LINE_GAP }) +
        BULLET_SPACE_AFTER
    })
    if (skills?.length)
      height +=
        STACK_SPACE_BEFORE +
        measureText(`${STACK_LABEL}${stackItemsText(skills)}`, {
          size: SIZE.stack,
        })
    return height + SIZE.body
  }

  const measureProject = (project) => {
    const name = (project.label || project.place || project.id).replace(
      /\n/g,
      ' ',
    )
    const year = periodYear(project.period ?? project.from)
    const links = resolveLinks(project, 'Demo')
    let height = measureText(`${name}${year ? `  (${year})` : ''}`, {
      bold: true,
    })
    height += measureText(project.resumeNote)
    if (links.length)
      height += measureText(links.map((link) => link.label).join('  ·  '))
    return height + SIZE.body
  }

  const entryHeading = (entry) => {
    if (entry.break || !entry.role || !entry.place) {
      paragraph(entryHeadline(entry), { bold: true, size: SIZE.entry })
      return
    }
    doc.font(FONT.bold).fontSize(SIZE.entry).fillColor(COLOR.text)
    doc.text(`${entry.role} — `, {
      width: contentWidth,
      lineGap: 1.5,
      continued: true,
    })
    doc.fillColor(COLOR.accent).text(entry.place)
  }

  paragraph(data.name, { bold: true, size: SIZE.name, color: COLOR.accent })
  doc.moveDown(0.2)
  paragraph(variant.title, { size: SIZE.title, color: COLOR.muted })

  if (data.location) {
    doc.moveDown(0.15)
    paragraph(data.location, { color: COLOR.muted })
  }

  if (data.languages?.length) {
    doc.moveDown(0.35)
    doc
      .font(FONT.bold)
      .fontSize(SIZE.body)
      .fillColor(COLOR.text)
      .text('Languages: ', {
        width: contentWidth,
        lineGap: 1.5,
        continued: true,
      })
    doc
      .font(FONT.regular)
      .fillColor(COLOR.muted)
      .text(
        data.languages
          .map((line) => [line.term, line.value].filter(Boolean).join(' — '))
          .join(LINK_SEPARATOR),
      )
  }

  const contacts = [
    data.email && { label: data.email, href: `mailto:${data.email}` },
    data.phone && { label: data.phone },
    ...socials
      .filter((social) => ['linkedin', 'github'].includes(social.label))
      .map((social) => ({
        label: stripProtocol(social.href),
        href: social.href,
      })),
  ].filter(Boolean)

  doc.moveDown(0.35)
  linkRow({ items: contacts, label: 'Contacts: ', emphasizedLabel: true })

  if (data.site) {
    doc.moveDown(0.7)
    portfolioLine(data.site)
  }

  sectionHeading('Summary')
  variant.summary.forEach((text, index) => {
    if (index > 0) doc.moveDown(0.35)
    paragraph(text, { lineGap: PROSE_LINE_GAP })
  })

  sectionHeading('Skills')
  groupSkills(data.skills, variant).forEach((group) => {
    const label = `${group.title}: `
    doc.font(FONT.bold).fontSize(SIZE.body).fillColor(COLOR.text)
    doc.text(label, { width: contentWidth, continued: true })
    doc.font(FONT.regular)
    doc.text(group.items.map((skill) => skill.label).join(', '), {
      width: contentWidth,
      lineGap: 1.5,
    })
    doc.moveDown(0.15)
  })

  const experienceEntries = data.experience
    .filter((entry) =>
      entry.resumeVariants
        ? entry.resumeVariants.includes(variant.key)
        : matchesVariantDomains(entry.domains, variant),
    )
    .filter((entry) => !(entry.break && !variant.domains.includes('web')))
  const listedExperienceIds = new Set(
    experienceEntries.filter((entry) => !entry.aside).map((entry) => entry.id),
  )

  sectionHeading('Experience')
  experienceEntries.forEach((entry, index) => {
    if (index > 0) doc.y += ENTRY_SPACE_BEFORE
    keepTogether(measureEntryHead(entry))

    entryHeading(entry)
    paragraph(entryMeta(entry), { color: COLOR.muted })
    const entrySkills = entry.resume?.skills ?? entry.skills
    if (entrySkills?.length) stackLine(entrySkills)
    entryLinksLine(entry)
    doc.moveDown(0.25)
    bullets(entryBullets(entry))
  })

  const experienceById = new Map(
    data.experience.map((entry) => [entry.id, entry]),
  )

  const resumeProjects = (data.projects ?? [])
    .map((project) => ({
      ...(project.dataFromExperience ? experienceById.get(project.id) : {}),
      ...project,
    }))
    .filter(
      (project) =>
        project.resumeNote &&
        matchesVariantDomains(project.domains, variant) &&
        !listedExperienceIds.has(project.id),
    )
  if (resumeProjects.length) {
    sectionHeading('Notable Projects', measureProject(resumeProjects[0]))
    resumeProjects.forEach((project, index) => {
      if (index > 0) doc.moveDown(0.4)
      const name = (project.label || project.place || project.id).replace(
        /\n/g,
        ' ',
      )
      const year = periodYear(project.period ?? project.from)
      doc.font(FONT.bold).fontSize(SIZE.body).fillColor(COLOR.text)
      doc.text(name, { width: contentWidth, continued: Boolean(year) })
      if (year) {
        doc.font(FONT.regular).fillColor(COLOR.muted)
        doc.text(`  (${year})`, { width: contentWidth, lineGap: 1.5 })
      }
      paragraph(project.resumeNote)
      linkRow({ items: resolveLinks(project, 'Demo') })
    })
  }

  sectionHeading('Education')
  data.education.forEach((entry, index) => {
    if (index > 0) doc.moveDown(0.5)
    paragraph(`${entry.degree}, ${entry.field}`, { bold: true })
    paragraph(
      `${entry.place}, ${entry.location} · ${entry.from} — ${entry.to}`,
      { color: COLOR.muted },
    )
  })
}

const writeVariant = async ({ variant, data, socials }) => {
  const doc = new PDFDocument({
    size: 'A4',
    margins: {
      top: PAGE_MARGIN,
      bottom: PAGE_MARGIN,
      left: PAGE_MARGIN,
      right: PAGE_MARGIN,
    },
    info: {
      Title: `${data.name} — ${variant.title}`,
      Author: data.name,
      Subject: variant.summary.join(' '),
      Keywords: selectVariantSkills(data.skills, variant)
        .map((skill) => skill.label)
        .join(', '),
    },
    lang: 'en-US',
    pdfVersion: '1.7',
    tagged: true,
    displayTitle: true,
  })

  registerFonts(doc)
  const target = join(outputDir, variant.file)
  const stream = createWriteStream(target)
  doc.pipe(stream)
  buildDocument({ variant, data, socials, doc })
  doc.end()

  await new Promise((done, fail) => {
    stream.on('finish', done)
    stream.on('error', fail)
  })

  return target
}

export const generateResumePdfs = async () => {
  const [experience, resume, socials, projects] = await Promise.all([
    readJson('src/app-data/experience.json'),
    readJson('src/app-data/resume.json'),
    readJson('src/app-data/socials.json'),
    readJson('src/app-data/projects.json'),
  ])

  await mkdir(outputDir, { recursive: true })

  const data = {
    ...experience,
    name: resume.name,
    ...resume,
    projects: projects.projects,
  }

  return Promise.all(
    Object.entries(resume.variants).map(([key, variant]) =>
      writeVariant({
        variant: { ...variant, key, domains: variant.domains ?? [key] },
        data,
        socials,
      }),
    ),
  )
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  const files = await generateResumePdfs()
  files.forEach((file) => console.log(`resume pdf → ${file}`))
}
