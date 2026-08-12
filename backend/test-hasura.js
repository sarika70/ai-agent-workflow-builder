require("dotenv").config({ override: true });

const { GraphQLClient, gql } = require("graphql-request");

const client = new GraphQLClient(
  process.env.HASURA_GRAPHQL_ENDPOINT,
  {
    headers: {
      "x-hasura-admin-secret": process.env.HASURA_ADMIN_SECRET,
    },
  }
);

const query = gql`
  query {
    workflows {
      id
      name
      description
      active
    }
  }
`;

async function test() {
  try {
    const result = await client.request(query);

    console.log("SUCCESS");
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.log("FAILED");
    console.log(error.message);
  }
}

test();