const test = require('node:test');
const assert = require('node:assert/strict');

test(
  'Report issuance, PDF generation and download security',
  { skip: process.env.RUN_DB_TESTS !== 'true' },
  async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DB_NAME, 'skills_assessment_accounts');

    const crypto = require('node:crypto');
    const bcrypt = require('bcrypt');
    const request = require('supertest');
    const db = require('../../src/config/database');
    const app = require('../../src/app');
    const storage = require('../../src/services/storage.service');

    const assignments = require('../../src/modules/assignments/assignments.service');

    const scoring = require('../../src/modules/scoring/scoring.service');

    const {
      requiresSecondReview,
    } = require('../../src/modules/scoring/review-policy');

    const users = {};
    const tokens = {};
    const suffix = crypto.randomUUID();
    const password = 'TemporaryReportPassword123!';
    const hash = await bcrypt.hash(password, 12);

    const originalUpload = storage.uploadPrivateFile;
    const originalSignedUrl = storage.generateSignedUrl;
    const originalDelete = storage.deleteFile;

    let uploadedPdf;
    let uploadCount = 0;

    const auth = (name) => `Bearer ${tokens[name]}`;
    const api = '/api/v1/reports';

    try {
      for (const [name, role] of [
        ['admin', 'admin'],
        ['candidate', 'candidate'],
        ['outsider', 'candidate'],
        ['assessor', 'assessor'],
      ]) {
        const email = `${name}-${suffix}@example.com`;

        const [user] = await db('users')
          .insert({
            full_name: `Report Test ${name}`,
            email,
            password_hash: hash,
            role,
            is_active: true,
            email_verified_at: db.fn.now(),
          })
          .returning('*');

        users[name] = user;

        const login = await request(app)
          .post('/api/v1/accounts/login')
          .send({ email, password })
          .expect(200);

        tokens[name] = login.body.data.access_token;
      }

      const [task] = await db('tasks')
        .insert({ created_by: users.admin.id })
        .returning('*');

      const [version] = await db('task_versions')
        .insert({
          task_id: task.id,
          version_number: 1,
          title: 'Cloud Engineering Assessment',
          description: 'Cloud deployment skills',
          instructions: 'Deploy a containerized application.',
          status: 'draft',
          created_by: users.admin.id,
        })
        .returning('*');

      const [rubric] = await db('rubrics')
        .insert({
          task_version_id: version.id,
          title: 'Cloud Engineering Rubric',
        })
        .returning('*');

      const [criterion] = await db('rubric_criteria')
        .insert({
          rubric_id: rubric.id,
          name: 'Deployment quality',
          description: 'Technical implementation quality',
          weight: 100,
          max_score: 100,
          position: 1,
        })
        .returning('*');

      await db('task_versions').where({ id: version.id }).update({
        status: 'published',
        published_at: db.fn.now(),
        published_by: users.admin.id,
      });

      let submissionId;

      do {
        submissionId = crypto.randomUUID();
      } while (requiresSecondReview(submissionId));

      await db('submissions').insert({
        id: submissionId,
        candidate_id: users.candidate.id,
        task_version_id: version.id,
        response_text: 'Deployment completed successfully.',
        status: 'draft',
      });

      await db('submissions').where({ id: submissionId }).update({
        status: 'submitted',
        submitted_at: db.fn.now(),
      });

      const issue = (name) =>
        request(app)
          .post(api)
          .set('Authorization', auth(name))
          .send({ submission_id: submissionId });

      await request(app).get(api).expect(401);
      await issue('candidate').expect(403);
      await issue('assessor').expect(403);
      await issue('admin').expect(409);

      console.log('PASS: Report issuance permissions');
      console.log('PASS: Incomplete assessment rejected');

      const assignment = await assignments.createAssignment(users.admin.id, {
        submission_id: submissionId,
        assessor_id: users.assessor.id,
        review_type: 'primary',
      });

      await assignments.startAssignment(users.assessor.id, assignment.id);

      await scoring.saveScores(users.assessor.id, assignment.id, {
        scores: [
          {
            criterion_id: criterion.id,
            score: 86,
            comment: 'Good technical implementation.',
          },
        ],
        feedback: 'Strong cloud deployment skills.',
      });

      await scoring.finalizeAssessment(users.assessor.id, assignment.id);

      const responses = await Promise.all([issue('admin'), issue('admin')]);

      assert.deepEqual(
        responses.map((response) => response.status).sort(),
        [201, 409]
      );

      const report = responses.find((response) => response.status === 201).body
        .data;

      const reportPath = `${api}/${report.id}`;

      assert.equal(report.final_score, 86);
      assert.equal(report.snapshot.result.final_score, 86);
      assert.equal(report.snapshot.task.version_number, 1);
      assert.equal(report.snapshot.reviews.length, 1);

      assert.ok(report.reference.startsWith('SAP-'));

      assert.ok(!JSON.stringify(report.snapshot).includes(users.assessor.id));

      console.log('PASS: Immutable assessment snapshot created');
      console.log('PASS: Concurrent duplicate issuance prevented');

      await request(app)
        .get(reportPath)
        .set('Authorization', auth('admin'))
        .expect(200);

      const own = await request(app)
        .get(reportPath)
        .set('Authorization', auth('candidate'))
        .expect(200);

      assert.equal(own.body.data.pdf_available, false);

      await request(app)
        .get(reportPath)
        .set('Authorization', auth('outsider'))
        .expect(404);

      await request(app)
        .get(reportPath)
        .set('Authorization', auth('assessor'))
        .expect(403);

      const outsiderList = await request(app)
        .get(api)
        .set('Authorization', auth('outsider'))
        .expect(200);

      assert.equal(outsiderList.body.data.length, 0);

      const candidateList = await request(app)
        .get(api)
        .set('Authorization', auth('candidate'))
        .expect(200);

      assert.equal(candidateList.body.data.length, 1);

      console.log('PASS: Candidate report ownership enforced');

      await db('users')
        .where({ id: users.candidate.id })
        .update({ full_name: 'Changed Candidate Name' });

      const unchanged = await request(app)
        .get(reportPath)
        .set('Authorization', auth('candidate'))
        .expect(200);

      assert.equal(
        unchanged.body.data.snapshot.candidate.full_name,
        users.candidate.full_name
      );

      await assert.rejects(
        db('reports').where({ id: report.id }).update({ final_score: 100 }),
        { code: '23514' }
      );

      await assert.rejects(db('reports').where({ id: report.id }).del(), {
        code: '23514',
      });

      console.log('PASS: Issued report cannot be changed or deleted');

      await request(app)
        .get(`${reportPath}/download`)
        .set('Authorization', auth('candidate'))
        .expect(404);

      storage.uploadPrivateFile = async ({ file, fileName, folder }) => {
        uploadCount++;

        assert.equal(folder, 'reports');

        uploadedPdf = Buffer.from(file, 'base64');

        assert.equal(uploadedPdf.subarray(0, 5).toString(), '%PDF-');

        return {
          fileId: crypto.randomUUID(),
          fileName,
          filePath: `/skills-assessment/reports/${fileName}`,
          size: uploadedPdf.length,
        };
      };

      storage.generateSignedUrl = (path, expiresIn) => {
        assert.equal(expiresIn, 300);
        assert.ok(path.includes('/reports/'));

        return 'https://example.com/private-report.pdf';
      };

      storage.deleteFile = async () => {};

      await request(app)
        .post(`${reportPath}/pdf`)
        .set('Authorization', auth('candidate'))
        .expect(403);

      const pdfResponses = await Promise.all(
        [1, 2].map(() =>
          request(app)
            .post(`${reportPath}/pdf`)
            .set('Authorization', auth('admin'))
            .expect(200)
        )
      );

      assert.equal(uploadCount, 1);

      const metadata = pdfResponses[0].body.data;

      assert.equal(metadata.mime_type, 'application/pdf');
      assert.equal(metadata.size_bytes, uploadedPdf.length);

      assert.equal(
        metadata.sha256,
        crypto.createHash('sha256').update(uploadedPdf).digest('hex')
      );

      assert.equal(metadata.id, pdfResponses[1].body.data.id);

      assert.equal(metadata.storage_path, undefined);
      assert.equal(metadata.storage_file_id, undefined);

      console.log('PASS: PDF generated successfully');
      console.log('PASS: SHA-256 checksum verified');
      console.log('PASS: Concurrent PDF generation is idempotent');

      const download = await request(app)
        .get(`${reportPath}/download`)
        .set('Authorization', auth('candidate'))
        .expect(200);

      assert.equal(download.body.data.expires_in, 300);
      assert.equal(download.body.data.sha256, metadata.sha256);
      assert.equal(download.headers['cache-control'], 'no-store');

      await request(app)
        .get(`${reportPath}/download`)
        .set('Authorization', auth('outsider'))
        .expect(404);

      await request(app)
        .get(`${reportPath}/download`)
        .set('Authorization', auth('assessor'))
        .expect(403);

      await request(app).get(`${reportPath}/download`).expect(401);

      const available = await request(app)
        .get(reportPath)
        .set('Authorization', auth('candidate'))
        .expect(200);

      assert.equal(available.body.data.pdf_available, true);

      console.log('PASS: Secure report download authorization');
      console.log('PASS: PDF availability correctly reported');
    } finally {
      storage.uploadPrivateFile = originalUpload;
      storage.generateSignedUrl = originalSignedUrl;
      storage.deleteFile = originalDelete;

      const ids = Object.values(users).map((user) => user.id);

      try {
        if (ids.length) {
          await db('sessions').whereIn('user_id', ids).del();

          await db('users').whereIn('id', ids).update({ is_active: false });
        }
      } finally {
        await db.destroy();
      }
    }
  }
);
