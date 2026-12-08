import { graphql, GraphQLList, GraphQLObjectType, GraphQLSchema } from 'graphql';

import { resolveLegacyEthnicity, resolveMultiValueDemographics, toList } from '../demographicsResolver';
import { ParticipantType } from './participant';

// Minimal schema exposing ParticipantType: the root resolver returns the raw ES `_source` documents, the same way the
// participants resolver does, so the query goes through the real race / ethnicity field definitions.
const buildSchema = (sources: Record<string, unknown>[]) =>
  new GraphQLSchema({
    query: new GraphQLObjectType({
      name: 'Query',
      fields: {
        participants: { type: new GraphQLList(ParticipantType), resolve: () => sources },
      },
    }),
  });

const query = `{
  participants {
    participant_id
    race { code display another_category collect_method { code } }
    ethnicity
    ethnicities { code display another_category collect_method { code } }
  }
}`;

describe('Participant.race, Participant.ethnicities and the deprecated Participant.ethnicity', () => {
  it('return lists for documents indexed with multi-valued or legacy single-valued demographics', async () => {
    const schema = buildSchema([
      {
        participant_id: 'P1',
        race: {
          code: ['White', 'Another Racial Category'],
          display: [],
          another_category: ['Metis'],
          collect_method: { code: 'Self-identified' },
        },
        ethnicity: {
          code: ['Haitian'],
          display: [],
          another_category: [],
          collect_method: { code: 'Self-identified' },
        },
      },
      // Single-valued race, ethnicity is the deprecated QCEthnicity string
      {
        participant_id: 'P2',
        race: { code: 'White', display: null, collect_method: { code: 'Self-identified' } },
        ethnicity: 'French Canadian',
      },
      { participant_id: 'P3' },
    ]);

    const result = await graphql({ schema, source: query });

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      participants: [
        {
          participant_id: 'P1',
          race: {
            code: ['White', 'Another Racial Category'],
            display: [],
            another_category: ['Metis'],
            collect_method: { code: 'Self-identified' },
          },
          ethnicity: 'Haitian',
          ethnicities: {
            code: ['Haitian'],
            display: [],
            another_category: [],
            collect_method: { code: 'Self-identified' },
          },
        },
        {
          participant_id: 'P2',
          race: { code: ['White'], display: [], another_category: [], collect_method: { code: 'Self-identified' } },
          ethnicity: 'French Canadian',
          ethnicities: null,
        },
        { participant_id: 'P3', race: null, ethnicity: null, ethnicities: null },
      ],
    });
  });
});

describe('toList', () => {
  it('wraps a single string, returns an array as is, and returns an empty array when missing', () => {
    expect(toList('White')).toEqual(['White']);
    expect(toList(['White', 'Black'])).toEqual(['White', 'Black']);
    expect(toList(null)).toEqual([]);
    expect(toList(undefined)).toEqual([]);
  });
});

describe('resolveMultiValueDemographics', () => {
  it('resolves a legacy string to null', () => {
    expect(resolveMultiValueDemographics('ethnicity')({ ethnicity: 'French Canadian' })).toBeNull();
  });
});

describe('resolveLegacyEthnicity', () => {
  it('returns a legacy string as is', () => {
    expect(resolveLegacyEthnicity({ ethnicity: 'French Canadian' })).toBe('French Canadian');
  });

  it('joins the display values of a multi-valued ethnicity, falling back to its codes', () => {
    expect(resolveLegacyEthnicity({ ethnicity: { code: ['a', 'b'], display: ['Haitian', 'Lebanese'] } })).toBe(
      'Haitian, Lebanese'
    );
    expect(resolveLegacyEthnicity({ ethnicity: { code: ['Haitian'], display: [] } })).toBe('Haitian');
  });

  it('returns null when ethnicity is missing or empty', () => {
    expect(resolveLegacyEthnicity({})).toBeNull();
    expect(resolveLegacyEthnicity({ ethnicity: null })).toBeNull();
    expect(resolveLegacyEthnicity({ ethnicity: { code: [], display: [] } })).toBeNull();
  });
});
