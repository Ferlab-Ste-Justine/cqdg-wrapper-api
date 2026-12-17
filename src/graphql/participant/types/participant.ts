import { aggsResolver, columnStateResolver, edgesResolver, hitsResolver } from '@ferlab/next/lib/common/resolvers';
import {
  aggregationsArgsType,
  AggsStateType,
  ColumnsStateType,
  hitsArgsType,
  MatchBoxStateType,
} from '@ferlab/next/lib/common/types';
import GraphQLJSON from '@ferlab/next/lib/common/types/jsonType';
import { GraphQLBoolean, GraphQLInt, GraphQLList, GraphQLObjectType, GraphQLString } from 'graphql';

import { esParticipantIndex } from '#src/config/env';
import { BiospecimensType } from '#src/graphql/biospecimen/types/biospecimen';
import { FilesType } from '#src/graphql/file/types/file';
import { PARTICIPANT_HEAVY_FIELDS, withoutHits, withSourceExcludes } from '#src/graphql/selection';
import { StudyType } from '#src/graphql/study/types/study';

import { resolveDemographicList, resolveLegacyEthnicity, resolveMultiValueDemographics } from '../demographicsResolver';
import extendedMapping from '../extendedMapping';
import DiagnosesType from './diagnoses';
import FamilyRelationshipsType from './familyRelationships';
import IcdsType from './icds';
import ParticipantAgg from './participantAgg';
import PhenotypesType from './phenotypes';

const CodeDisplayCollectMethodType = new GraphQLObjectType({
  name: 'CodeDisplayCollectMethodType',
  fields: () => ({
    code: { type: GraphQLString },
    display: { type: GraphQLString },
  }),
});

/** Single-valued demographics: gender and sex at birth */
const CodeDisplayMethodType = new GraphQLObjectType({
  name: 'CodeDisplayMethodType',
  fields: () => ({
    code: { type: GraphQLString },
    display: { type: GraphQLString },
    another_category: { type: GraphQLString },
    collect_method: { type: CodeDisplayCollectMethodType },
  }),
});

/** Multi-valued demographics: race and ethnicity, with a single collection method */
const CodeDisplayListMethodType = new GraphQLObjectType({
  name: 'CodeDisplayListMethodType',
  fields: () => ({
    code: { type: new GraphQLList(GraphQLString), resolve: resolveDemographicList('code') },
    display: { type: new GraphQLList(GraphQLString), resolve: resolveDemographicList('display') },
    another_category: {
      type: new GraphQLList(GraphQLString),
      resolve: resolveDemographicList('another_category'),
    },
    collect_method: { type: CodeDisplayCollectMethodType },
  }),
});

export const ParticipantType = new GraphQLObjectType({
  name: 'Participant',
  fields: () => ({
    id: { type: GraphQLString },
    participant_id: { type: GraphQLString },
    participant_2_id: { type: GraphQLString },
    sex: { type: GraphQLString },
    sex_at_birth: { type: CodeDisplayMethodType },
    gender: { type: CodeDisplayMethodType },
    race: { type: CodeDisplayListMethodType, resolve: resolveMultiValueDemographics('race') },
    age_at_recruitment: { type: GraphQLString },
    age_of_death: { type: GraphQLString },
    cause_of_death: { type: GraphQLString },
    deceasedBoolean: { type: GraphQLBoolean },
    ethnicity: {
      type: GraphQLString,
      deprecationReason: 'Use `ethnicities`, which exposes the multi-valued ethnicity with its collection method.',
      resolve: resolveLegacyEthnicity,
    },
    ethnicities: { type: CodeDisplayListMethodType, resolve: resolveMultiValueDemographics('ethnicity') },
    family_id: { type: GraphQLString },
    family_type: { type: GraphQLString },
    is_a_proband: { type: GraphQLBoolean },
    is_affected: { type: GraphQLString },
    relationship_to_proband: { type: GraphQLString },
    security: { type: GraphQLString },
    study_code: { type: GraphQLString },
    study_id: { type: GraphQLString },
    submitter_participant_id: { type: GraphQLString },
    vital_status: { type: GraphQLString },
    study: { type: StudyType },
    files: { type: FilesType },
    biospecimens: { type: BiospecimensType },
    family_relationships: { type: FamilyRelationshipsType },
    icd_tagged: { type: IcdsType },
    diagnoses: { type: DiagnosesType },
    mondo: { type: DiagnosesType },
    mondo_tagged: { type: DiagnosesType },
    phenotypes_tagged: { type: PhenotypesType },
    non_observed_phenotype_tagged: { type: PhenotypesType },
    observed_phenotype_tagged: { type: PhenotypesType },
    observed_phenotypes: { type: PhenotypesType },
  }),
  extensions: {
    nestedFields: [
      'files',
      'files.biospecimens',
      'biospecimens',
      'family_relationships',
      'icd_tagged',
      'diagnoses',
      'mondo',
      'mondo_tagged',
      'phenotypes_tagged',
      'non_observed_phenotype_tagged',
      'observed_phenotype_tagged',
      'observed_phenotypes',
      'study.programs',
    ],
    esIndex: esParticipantIndex,
  },
});

const ParticipantEdgesType = new GraphQLObjectType({
  name: 'ParticipantEdgesType',
  fields: () => ({
    searchAfter: { type: GraphQLJSON },
    node: { type: ParticipantType },
  }),
});

const ParticipantHitsType = new GraphQLObjectType({
  name: 'ParticipantHitsType',
  fields: () => ({
    total: { type: GraphQLInt },
    edges: {
      type: new GraphQLList(ParticipantEdgesType),
      resolve: (parent) => edgesResolver(parent),
    },
  }),
});

export const ParticipantsType = new GraphQLObjectType({
  name: 'ParticipantsType',
  fields: () => ({
    hits: {
      type: ParticipantHitsType,
      args: hitsArgsType,
      resolve: (parent, args, context, info) => {
        const esClient = withSourceExcludes(context.esClient, info, PARTICIPANT_HEAVY_FIELDS);
        return hitsResolver(parent, args, ParticipantType, esClient, context.devMode);
      },
    },
    mapping: { type: GraphQLJSON },
    extended: {
      type: GraphQLJSON,
      resolve: () => extendedMapping,
    },
    aggsState: { type: AggsStateType },
    columnsState: {
      type: ColumnsStateType,
      resolve: (_, args, context) => columnStateResolver(args, ParticipantType, context.esClient),
    },
    matchBoxState: { type: MatchBoxStateType },
    aggregations: {
      type: ParticipantAgg,
      args: aggregationsArgsType,
      resolve: (parent, args, context, info) =>
        aggsResolver(args, info, ParticipantType, withoutHits(context.esClient)),
    },
  }),
});

export default ParticipantsType;
