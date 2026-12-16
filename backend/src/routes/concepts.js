const express = require("express");
const { pool, withTransaction } = require("../config/db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// GET /api/concepts — List approved dictionary concepts & lineage
router.get("/", async (_req, res) => {
  try {
    const [concepts, relations] = await Promise.all([
      pool.query(
        `SELECT c.*,
                (SELECT COUNT(*)::int FROM god_concept gc WHERE gc.concept_id = c.concept_id) AS god_holders
         FROM concept c
         WHERE c.status = 'APPROVED'
         ORDER BY c.is_admin_only ASC, c.category ASC, c.name ASC`
      ),
      pool.query(
        `SELECT cr.*, c1.name AS source_name, c2.name AS target_name, c3.name AS secondary_input_name
         FROM concept_relation cr
         JOIN concept c1 ON c1.concept_id = cr.source_concept_id
         JOIN concept c2 ON c2.concept_id = cr.target_concept_id
         LEFT JOIN concept c3 ON c3.concept_id = cr.secondary_input_id`
      )
    ]);
    return res.json({ concepts: concepts.rows, relations: relations.rows });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch Concept Dictionary." });
  }
});

// POST /api/concepts/combine — Confirmed Decision #6: Controlled Concept Combination / Evolution
router.post("/combine", requireAuth, async (req, res) => {
  try {
    const { concept_a_id, concept_b_id } = req.body;
    if (!concept_a_id) {
      return res.status(400).json({ error: "At least one source concept is required." });
    }

    const outcome = await withTransaction(async (client) => {
      // Check if an approved evolution or combination recipe exists
      let recipeRes;
      if (concept_b_id) {
        recipeRes = await client.query(
          `SELECT cr.*, target.concept_id, target.name, target.description, target.category, target.concept_type
           FROM concept_relation cr
           JOIN concept target ON target.concept_id = cr.target_concept_id
           WHERE cr.relation_type = 'COMBINES_INTO'
             AND target.status = 'APPROVED'
             AND ((cr.source_concept_id = $1 AND cr.secondary_input_id = $2)
               OR (cr.source_concept_id = $2 AND cr.secondary_input_id = $1))`,
          [concept_a_id, concept_b_id]
        );
      } else {
        recipeRes = await client.query(
          `SELECT cr.*, target.concept_id, target.name, target.description, target.category, target.concept_type
           FROM concept_relation cr
           JOIN concept target ON target.concept_id = cr.target_concept_id
           WHERE cr.relation_type = 'EVOLVES_INTO'
             AND target.status = 'APPROVED'
             AND cr.source_concept_id = $1`,
          [concept_a_id]
        );
      }

      if (recipeRes.rows.length === 0) {
        const err = new Error("No approved evolution or combination recipe exists for those concepts.");
        err.status = 400;
        throw err;
      }

      const evolved = recipeRes.rows[0];
      const role = concept_b_id ? "COMBINED" : "EVOLVED";

      await client.query(
        `INSERT INTO god_concept (god_id, concept_id, association_role)
         VALUES ($1, $2, $3)
         ON CONFLICT (god_id, concept_id, association_role) DO NOTHING`,
        [req.god.god_id, evolved.concept_id, role]
      );

      await client.query(
        `INSERT INTO audit_log (actor_god_id, action_type, target_type, target_id, metadata)
         VALUES ($1, 'CONCEPT_SYNTHESIS', 'CONCEPT', $2, $3)`,
        [req.god.god_id, evolved.concept_id, JSON.stringify({ concept_a_id, concept_b_id, role })]
      );

      return evolved;
    });

    return res.json({
      message: `Concept synthesized: ${outcome.name}!`,
      concept: outcome
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Concept synthesis failed." });
  }
});

// POST /api/concepts/propose — Submit a new concept for dictionary governance review
router.post("/propose", requireAuth, async (req, res) => {
  try {
    const { name, category, description } = req.body;
    if (!name || name.trim().length < 2) {
      return res.status(400).json({ error: "Concept name is required." });
    }
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const created = await pool.query(
      `INSERT INTO concept (name, slug, category, description, concept_type, status, created_by)
       VALUES ($1, $2, $3, $4, 'BASE', 'PENDING', $5)
       RETURNING *`,
      [name.trim(), slug, (category || "CUSTOM").toUpperCase(), description || "", req.god.god_id]
    );
    return res.status(201).json({
      message: "Concept submitted to the Dictionary Guardians for approval.",
      concept: created.rows[0]
    });
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "That concept already exists or is pending review." });
    return res.status(500).json({ error: "Failed to propose concept." });
  }
});

module.exports = router;
