import { PrismaClient } from '@prisma/client';
import { PasswordUtil } from '../src/common/security/password.util';
import { TotpUtil } from '../src/common/security/totp.util';

const prisma = new PrismaClient();

async function main() {
  const args = process.argv.slice(2);

  const getArg = (flag: string): string | undefined => {
    const idx = args.indexOf(flag);
    if (idx !== -1 && idx + 1 < args.length) {
      return args[idx + 1];
    }
    return undefined;
  };

  const hasFlag = (flag: string): boolean => args.includes(flag);

  console.log('========================================================');
  console.log('       Muslim Cave — Super Admin Management Tool        ');
  console.log('========================================================\n');

  // ACTION: CREATE NEW ADMIN
  if (hasFlag('--create')) {
    const email = getArg('--email');
    const username = getArg('--username');
    const password = getArg('--password');

    if (!email || !username || !password) {
      console.error('❌ Error: --create requires --email, --username, and --password');
      console.log('Example: ts-node scripts/manage-admin.ts --create --email me@domain.com --username me --password "MySecretPass#123"\n');
      process.exit(1);
    }

    const totpSecret = TotpUtil.generateSecret();
    const recoveryCodes = TotpUtil.generateRecoveryCodes(10);
    const hashedRecoveryCodes = recoveryCodes.map((c) => PasswordUtil.hashRecoveryCode(c));
    const passwordHash = PasswordUtil.hashPassword(password);

    const user = await prisma.adminUser.create({
      data: {
        email,
        username,
        passwordHash,
        totpSecret,
        recoveryCodes: hashedRecoveryCodes,
      },
    });

    const otpAuthUri = TotpUtil.generateOtpAuthUrl('Muslim Cave', username, totpSecret);

    console.log(`✓ Admin user successfully created (ID: ${user.id})\n`);
    console.log(`  Username:       ${username}`);
    console.log(`  Email:          ${email}`);
    console.log(`  Password:       ${password}`);
    console.log(`  TOTP Secret:    ${totpSecret}`);
    console.log(`  OTPAuth URI:    ${otpAuthUri}`);
    console.log('\n  Emergency Recovery Codes (Save these safely):');
    recoveryCodes.forEach((code, i) => console.log(`   ${i + 1}. ${code}`));
    console.log('\n========================================================');
    return;
  }

  // Find existing admin (default to first admin or specified --username/--email)
  const filterEmail = getArg('--email');
  const filterUsername = getArg('--username');

  let admin = null;
  if (filterEmail) {
    admin = await prisma.adminUser.findUnique({ where: { email: filterEmail } });
  } else if (filterUsername) {
    admin = await prisma.adminUser.findUnique({ where: { username: filterUsername } });
  } else {
    admin = await prisma.adminUser.findFirst({ orderBy: { createdAt: 'asc' } });
  }

  if (!admin) {
    console.log('⚠️ No admin users found in the database.');
    console.log('Run seed (pnpm --filter @muslim-cave/api seed) or create one:');
    console.log('ts-node scripts/manage-admin.ts --create --email admin@cave.internal --username admin --password "Pass123!"');
    return;
  }

  // ACTION: CHANGE PASSWORD
  const newPassword = getArg('--password');
  if (newPassword) {
    const passwordHash = PasswordUtil.hashPassword(newPassword);
    await prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        passwordHash,
        failedLoginAttempts: 0,
        lockoutUntil: null,
      },
    });
    console.log(`✓ Password updated successfully for admin "${admin.username}" (${admin.email})!`);
  }

  // ACTION: RESET TOTP MFA
  if (hasFlag('--reset-totp')) {
    const newTotpSecret = TotpUtil.generateSecret();
    const newRecoveryCodes = TotpUtil.generateRecoveryCodes(10);
    const hashedCodes = newRecoveryCodes.map((c) => PasswordUtil.hashRecoveryCode(c));

    await prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        totpSecret: newTotpSecret,
        recoveryCodes: hashedCodes,
        failedLoginAttempts: 0,
        lockoutUntil: null,
      },
    });

    const otpAuthUri = TotpUtil.generateOtpAuthUrl('Muslim Cave', admin.username, newTotpSecret);

    console.log(`✓ TOTP MFA Secret reset successfully for "${admin.username}"!`);
    console.log(`  New TOTP Secret:  ${newTotpSecret}`);
    console.log(`  New OTPAuth URI:  ${otpAuthUri}`);
    console.log('\n  New One-time Recovery Codes:');
    newRecoveryCodes.forEach((code, i) => console.log(`   ${i + 1}. ${code}`));
    console.log('\nAdd this secret manually into Google Authenticator / 1Password, or import via OTP URI.');
  }

  // ACTION: UNLOCK ACCOUNT
  if (hasFlag('--unlock')) {
    await prisma.adminUser.update({
      where: { id: admin.id },
      data: {
        failedLoginAttempts: 0,
        lockoutUntil: null,
      },
    });
    console.log(`✓ Admin account "${admin.username}" unlocked successfully!`);
  }

  // If no action flags were passed, display current admin status and help
  if (!newPassword && !hasFlag('--reset-totp') && !hasFlag('--unlock')) {
    console.log(`Current Super Admin Account:`);
    console.log(`  ID:                     ${admin.id}`);
    console.log(`  Username:               ${admin.username}`);
    console.log(`  Email:                  ${admin.email}`);
    console.log(`  TOTP MFA Secret:        ${admin.totpSecret}`);
    console.log(`  Failed Login Attempts:  ${admin.failedLoginAttempts}`);
    console.log(`  Account Locked:         ${admin.lockoutUntil && admin.lockoutUntil > new Date() ? 'YES (until ' + admin.lockoutUntil.toISOString() + ')' : 'NO'}`);
    console.log(`  Created At:             ${admin.createdAt.toISOString()}`);
    console.log('\n--------------------------------------------------------');
    console.log('Available Commands:\n');
    console.log('1. Change Password:');
    console.log('   pnpm --filter @muslim-cave/api admin:manage --password "YourNewSecurePassword!"\n');
    console.log('2. Reset TOTP / Generate New Authenticator Key & Recovery Codes:');
    console.log('   pnpm --filter @muslim-cave/api admin:manage --reset-totp\n');
    console.log('3. Unlock Account (if locked by failed attempts):');
    console.log('   pnpm --filter @muslim-cave/api admin:manage --unlock\n');
    console.log('4. Create Another Admin:');
    console.log('   pnpm --filter @muslim-cave/api admin:manage --create --username myname --email my@email.com --password "MyPassword!"\n');
  }

  console.log('========================================================\n');
}

main()
  .catch((e) => {
    console.error('❌ Script failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
