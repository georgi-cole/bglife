import { choose, defaultPlayChoice, doAction, doLifeActivity, doPathAction, doPregnancyAction,
  getChoices, getCityOpportunity, getLifeActivities, getPersonActivities, nameNewborns } from '../src/engine.ts';
import { findJob, insuranceView, workView } from '../src/employment.ts';
import { childhoodDecision } from '../src/journalDecisions.ts';
import { healthCareActivities } from '../src/lifeCare.ts';
import { healthCareCase } from '../src/lifeHealth.ts';
import { pathActionBlock } from '../src/lifePath.ts';
import { isCity } from '../src/cities.ts';
import { onMaternityLeave } from '../src/maternity.ts';
import { legacyGenericJob, pathCities } from '../src/pathCatalog.ts';
import { allPrograms, universityView } from '../src/university.ts';
import { getWorkDecision } from '../src/workplace.ts';
import { workTrack } from '../src/workplaceContent.ts';
import { personAge } from '../src/peopleIdentity.ts';

/** These are reproducible player strategies, never event-selection overrides. */
export const CONTENT_PLAY_POLICIES = [
  { id: 'baseline', description: 'Birthday policy: alternate childhood and affordable city/content choices by life index plus age. Only seek emergency care. No deliberate study, employment, relationship or parenthood actions.', targets: [] },
  { id: 'employment', description: 'Study at school, apply and interview for permanent local work, practise, request earned raises, claim an eligible pension and resign. Walk and obtain care for existing health problems. Choose the first affordable displayed city/content option.', targets: ['employed', 'retired'] },
  { id: 'university', description: 'Study at school, apply to a local non-practical university course (or move through the normal enrollment action), support tuition with a real job, complete coursework and exams, and apply for scholarships. Then continue the employment strategy.', targets: ['universityEnrolled', 'universityGraduated'] },
  { id: 'romance', description: 'Use the employment strategy, meet an available partner through the normal dating actions, spend time together, commit, become engaged and marry when the normal bond and cash requirements are met.', targets: ['partnered', 'married'] },
  { id: 'parenthood', description: 'Use the romance strategy. From age 24, alternating pairs of lives attempt natural conception or apply for adoption. Complete pregnancy notices, trimesters and baby naming or accept an offered adoption. Stop deliberate attempts after the first child and continue normal birthdays.', targets: ['parent', 'childAtLeast8'] },
  { id: 'software', description: 'Earn a tech qualification through ordinary school or university actions while working for tuition. Seek a permanent QA/software role, moving to Sofia through the normal paid action if the current city has none. Apply and interview, resign from the old job only for a move or an actual offer, then accept the qualified role. Continue the employment strategy.', targets: ['softwareWork'] },
  { id: 'healthcare', description: 'Earn the school diploma and seek a permanent health-track administrative role whose actual qualification is secondary education. Use a local opening or pay to move to Vratsa. Apply, interview and accept through the ordinary work actions; this cohort does not claim a clinical qualification. Continue the employment strategy.', targets: ['healthcareWork'] },
  { id: 'logistics', description: 'Seek a permanent logistics role with no formal qualification requirement. Use a local opening or save wages and pay to move to Plovdiv. Apply, interview and accept through the ordinary work actions, then continue the employment strategy.', targets: ['logisticsWork'] },
];
export const ORIGINAL_CONTENT_PLAY_POLICY_IDS = Object.freeze(['baseline', 'employment', 'university', 'romance', 'parenthood']);

export const POLICY_MILESTONES = ['employed', 'universityEnrolled', 'universityGraduated', 'partnered', 'married', 'parent', 'childAtLeast8', 'retired', 'age80', 'softwareWork', 'healthcareWork', 'logisticsWork'];

const professionalStrategies = {
  software: { tracks: ['qa', 'software'], requirements: ['tech'], destination: 'sofia' },
  healthcare: { tracks: ['health'], requirements: ['none', 'secondary'], destination: 'vratsa' },
  logistics: { tracks: ['logistics'], requirements: ['none'], destination: 'plovdiv' },
};

/** A legacy career label, placeholder or inactive maternity contract is not evidence. */
export function recognizedPolicyWorkTrack(life) {
  const contract = life.path?.work.job;
  const job = contract && isCity(contract.city) ? findJob(contract.city, contract.job) : null;
  return job && job.id !== legacyGenericJob.id && !onMaternityLeave(life) ? workTrack(job).id : null;
}

export function policyMilestones(life) {
  const family = life.lifeSystems.family;
  const children = family.childProfiles.map((_, index) => 'child-' + index).filter(id => !life.deceased[id]);
  const track = recognizedPolicyWorkTrack(life);
  return {
    employed: Boolean(life.path?.work.job),
    universityEnrolled: Boolean(life.path?.university.student && !life.path.university.student.paused),
    universityGraduated: Boolean(life.path?.university.degrees.length),
    partnered: Boolean(family.partner && !life.deceased[family.partner]),
    married: Boolean(family.stage === 'married' && family.partner && !life.deceased[family.partner]),
    parent: children.length > 0,
    childAtLeast8: children.some(id => (personAge(life, id) ?? -1) >= 8),
    retired: Boolean(life.path?.work.pension && !life.path.work.job),
    age80: life.age >= 80,
    softwareWork: track === 'qa' || track === 'software',
    healthcareWork: track === 'health',
    logisticsWork: track === 'logistics',
  };
}

export function createPolicyProgress() {
  return { actedAt: new Set(), successfulActions: 0, attemptedActions: 0, actionCounts: new Map(), milestones: {}, milestoneActions: {}, milestoneContexts: {}, maximumActionsInOneTurn: 0 };
}

export function observePolicyState(life, progress, action = null) {
  for (const [name, achieved] of Object.entries(policyMilestones(life))) {
    if (achieved && progress.milestones[name] === undefined) {
      progress.milestones[name] = life.age;
      progress.milestoneActions[name] = action;
      progress.milestoneContexts[name] = { city: life.city, job: life.path?.work.job?.job ?? null,
        jobCity: life.path?.work.job?.city ?? null, workTrack: recognizedPolicyWorkTrack(life),
        secondaryDiploma: Boolean(life.path?.school.diploma),
        vocationalField: life.path?.school.diploma?.vocational ?? null,
        degreeFields: [...new Set(life.path?.university.degrees.map(degree => degree.field) ?? [])] };
    }
  }
}

/** All state transitions go through exported game commands and are replayable. */
export function applyContentPlayPolicy(initial, policyId, index, progress, { rotateRemoteChoices = false } = {}) {
  if (!CONTENT_PLAY_POLICIES.some(policy => policy.id === policyId)) throw new Error('Unknown content play policy: ' + policyId);
  let life = initial, accepted = 0;
  const apply = (kind, id, action) => {
    progress.attemptedActions++;
    const next = action(life);
    if (next === life) return false;
    if (next.commands.length <= life.commands.length) throw new Error('Policy action did not record a game command: ' + id);
    life = next;
    accepted++;
    if (accepted > 48) throw new Error('Policy exceeded its per-turn action budget');
    progress.successfulActions++;
    const key = kind + ':' + id;
    progress.actionCounts.set(key, (progress.actionCounts.get(key) ?? 0) + 1);
    observePolicyState(life, progress, key);
    return true;
  };
  const path = id => apply('path', id, state => doPathAction(state, id));
  const activity = id => {
    const person = id.startsWith('people.') ? id.split('.')[1] : null;
    const option = (person ? getPersonActivities(life, person) : getLifeActivities(life)).find(row => row.id === id && !row.blocked);
    return option ? apply('activity', id, state => doLifeActivity(state, id)) : false;
  };
  const chooseOpportunity = () => {
    const options = getCityOpportunity(life)?.options.filter(row => !row.blocked) ?? [];
    if (!options.length) return;
    const rotate = policyId === 'baseline' || (rotateRemoteChoices && options[0].option.id.startsWith('remote-content.'));
    const selected = options[rotate ? (index + life.age) % options.length : 0].option;
    apply('decision', selected.id, state => doAction(state, selected.id));
  };
  const finish = () => {
    progress.maximumActionsInOneTurn = Math.max(progress.maximumActionsInOneTurn, accepted);
    observePolicyState(life, progress);
    return life;
  };

  // Birthdays are not advanced here. Pregnancy subturns and notices must not
  // repeat a year's job applications, care, dates or conception attempts.
  const reproduction = life.lifeSystems.reproduction;
  if (reproduction.naming) {
    const names = reproduction.naming.newborns.map(child => child.firstName);
    apply('naming', 'name-children', state => nameNewborns(state, names, reproduction.naming.surnames[0]));
    return finish();
  }
  if (reproduction.notice) {
    const id = reproduction.notice.kind === 'test' ? 'pregnancy-test' : 'pregnancy-read';
    apply('pregnancy', id, state => doPregnancyAction(state, id));
    return finish();
  }
  if (reproduction.pregnancy?.gestation) return finish();
  // Every strategy answers the displayed childhood prompt through the same
  // recorded command as the UI, so later years exercise its actual consequence.
  const childhood = childhoodDecision(life);
  if (childhood) {
    const options = childhood.options.filter(row => !row.blocked);
    const selected = options[policyId === 'baseline' ? (index + life.age) % options.length : 0]?.option;
    if (selected) apply('decision', selected.id, state => doAction(state, selected.id));
  }
  if (policyId === 'baseline') {
    if (healthCareCase(life)?.severity === 'urgent') activity('hospital.emergency');
    chooseOpportunity();
    return finish();
  }

  const story = defaultPlayChoice(life) ?? getChoices(life)[0];
  if (story) apply('story', story.id, state => choose(state, story.id));
  chooseOpportunity();
  const workDecision = getWorkDecision(life)?.actions.find(action => !pathActionBlock(life, action));
  if (workDecision) path(workDecision.id);
  if (progress.actedAt.has(life.age)) return finish();
  progress.actedAt.add(life.age);

  for (let step = 0; step < 2 && life.lifeSystems.medicalIssue; step++) {
    const visit = healthCareActivities(life)[0];
    if (!visit || life.usedActions.includes(visit.id)) break;
    activity(visit.id);
  }
  activity('gym.walk');
  if (life.path?.school.grade !== null && !life.path?.school.left) {
    // Four available study tasks, bounded by the same effort budget as the UI.
    for (const id of ['school.study.math', 'school.homework.math', 'school.study.bulgarian', 'school.homework.bulgarian']) path(id);
  }

  const maintainEmployment = () => {
    if (!life.path || life.age < 18) return;
    if (life.path.work.pension) {
      if (life.path.work.job) path('work.leave');
      return;
    }
    const pension = insuranceView(life, life.path.work).actions.find(row => row.id === 'insurance.pension' && !pathActionBlock(life, row));
    if (pension) {
      path(pension.id);
      if (life.path.work.pension && life.path.work.job) path('work.leave');
      return;
    }
    if (!life.path.work.job) {
      path('work.prepare');
      const vacancies = workView(life, life.path.work).vacancies
        .filter(job => !job.termMonths)
        .sort((a, b) => b.wageRatio - a.wageRatio || a.id.localeCompare(b.id));
      let applications = 0;
      for (const vacancy of vacancies) {
        if (life.path.work.job || applications === 3) break;
        const applyId = 'work.apply.' + vacancy.id;
        const allowed = workView(life, life.path.work).actions.find(row => row.id === applyId && !pathActionBlock(life, row));
        if (!allowed) continue;
        applications++;
        path(applyId);
        if (life.path.work.applications[vacancy.id] === 'interview') path('work.interview.' + vacancy.id + '.learn');
        if (life.path.work.applications[vacancy.id] === 'offer') path('work.accept.' + vacancy.id);
      }
    }
    if (life.path.work.job) {
      path('work.practice');
      path('work.raise');
    }
  };

  const professional = professionalStrategies[policyId];
  const hasTechQualification = () => life.path?.school.diploma?.vocational === 'tech'
    || life.path?.university.degrees.some(degree => degree.field === 'tech');
  if ((policyId === 'university' || policyId === 'software') && life.path && life.age >= 18 && life.age <= 35
    && (policyId === 'software' ? !hasTechQualification() : !life.path.university.degrees.length)) {
    if (!life.path.university.student && life.path.school.diploma) {
      // Local courses first. A move, if needed, is paid for and recorded by
      // university.enroll; no city, diploma, money or admission result is injected.
      const programs = allPrograms.filter(({ program }) => !program.admission.practical && !program.admission.exam
        && (policyId !== 'software' || program.field === 'tech'))
        .sort((a, b) => Number(b.city === life.city) - Number(a.city === life.city)
          || (a.program.admission.state ?? 7) - (b.program.admission.state ?? 7)
          || a.program.years - b.program.years || a.program.id.localeCompare(b.program.id));
      for (const { city, program } of programs.slice(0, 3)) {
        path('university.apply.' + program.id);
        const offer = life.path.university.applications[program.id];
        if (!offer || offer.outcome === 'refused') continue;
        // A relocating student saves first, then ends the real work contract.
        if (city !== life.city && life.path.work.job && life.cash >= 200_000) path('work.leave');
        const enrollment = universityView(life, life.path.university, life.path.school.diploma).actions
          .find(row => row.id === 'university.enroll.' + program.id && !pathActionBlock(life, row));
        if (enrollment && path(enrollment.id)) break;
      }
    }
    if (life.path.university.student) {
      if (life.path.university.student.paused) path('university.resume');
      for (const id of ['university.study', 'university.coursework', 'university.session', 'university.scholarship']) path(id);
    }
  }
  if (professional && life.path && life.age >= 18 && !life.path.work.pension
    && !professional.tracks.includes(recognizedPolicyWorkTrack(life))) {
    const qualified = policyId === 'software' ? hasTechQualification()
      : policyId === 'healthcare' ? Boolean(life.path.school.diploma) : true;
    const targetJob = job => !job.termMonths && professional.tracks.includes(workTrack(job).id)
      && professional.requirements.includes(job.requirement);
    if (qualified) {
      // The job catalogue identifies destinations, not successful applications.
      // A paid move and every hiring step still run through public game commands.
      if (!pathCities[life.city].jobs.some(targetJob) && !life.path.university.student
        && life.cash >= 200_000 && !life.usedActions.some(id => id.startsWith('move.'))) {
        if (life.path.work.job) path('work.leave');
        apply('move', professional.destination, state => doAction(state, 'move.' + professional.destination));
      }
      path('work.prepare');
      const vacancies = workView(life, life.path.work).vacancies.filter(targetJob)
        .sort((a, b) => {
          // Both existing software tracks are exercised without changing their gates.
          const preferred = index % 2 ? 'software' : 'qa';
          return Number(workTrack(b).id === preferred) - Number(workTrack(a).id === preferred)
            || a.id.localeCompare(b.id);
        });
      let applications = 0;
      for (const vacancy of vacancies) {
        if (professional.tracks.includes(recognizedPolicyWorkTrack(life)) || applications === 3) break;
        const applyId = 'work.apply.' + vacancy.id;
        const allowed = workView(life, life.path.work).actions.find(row => row.id === applyId && !pathActionBlock(life, row));
        if (!allowed) continue;
        applications++;
        path(applyId);
        if (life.path.work.applications[vacancy.id] === 'interview') {
          path('work.interview.' + vacancy.id + (policyId === 'software' ? '.task' : '.learn'));
        }
        if (life.path.work.applications[vacancy.id] === 'offer') {
          if (life.path.work.job) path('work.leave');
          path('work.accept.' + vacancy.id);
        }
      }
    }
  }
  maintainEmployment();

  if ((policyId === 'romance' || policyId === 'parenthood') && life.age >= 18) {
    const family = () => life.lifeSystems.family;
    if (!family().partner) {
      const method = life.avatar?.presentation === 'male' ? 'dating-introduction' : 'dating-app';
      const option = getLifeActivities(life).find(row => row.branch?.id === method && !row.blocked);
      if (option) activity(option.id);
      else activity(life.avatar?.presentation === 'male' ? 'family.dating-service' : 'family.tinder');
    }
    activity('family.time-together');
    for (const id of ['family.commit', 'family.engage', 'family.marry']) activity(id);
    if (policyId === 'parenthood' && family().children === 0 && life.age >= 24 && life.age <= 39) {
      // Both routes contain men and women: natural,natural,adoption,adoption.
      const adopt = index % 4 >= 2;
      if (adopt && family().stage === 'married') {
        if (life.lifeSystems.reproduction.adoption?.stage === 'offer') activity('adoption.start-placement');
        else if (!life.lifeSystems.reproduction.adoption) activity('adoption.apply');
      } else if (!adopt && family().partner && family().stage === 'married') {
        activity('people.' + family().partner + '.intimacy.try');
      }
    }
  }
  return finish();
}
